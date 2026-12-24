/**
 * Modo sin internet en la app: la cola guardada en el celular, el estado de conexión
 * y cómo se reflejan los cambios pendientes en los datos que se ven.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onlineManager, type QueryKey } from '@tanstack/react-query';

import { queryClient } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase/client';

import { executeOp, type TaskRunner } from './executor';
import { Outbox, type NewOp, type OfflineTable, type Op } from './outbox';
import { applyOps, applyOpsToOne, pendingCount } from './overlay';

export const outbox = new Outbox(AsyncStorage);

// ---------- Tareas que necesitan la base (se corren al subir) ----------

const tasks: Record<string, TaskRunner> = {};

export function registerTask(name: string, run: TaskRunner) {
  tasks[name] = run;
}

// ---------- Dónde vive cada tabla en el caché ----------

/**
 * Para cada consulta guardada de una tabla: `list` = qué altas nuevas le corresponden;
 * `one` = es el detalle de un solo registro con ese id.
 */
export type CacheRule = (key: QueryKey) => { list: (row: never) => boolean } | { one: string };

const cacheRules = new Map<OfflineTable, { prefix: QueryKey; rule: CacheRule }>();

export function registerCacheRule(table: OfflineTable, prefix: QueryKey, rule: CacheRule) {
  cacheRules.set(table, { prefix, rule });
}

registerCacheRule('transactions', ['transactions'], (key) => {
  if (key[1] === 'period') {
    const periodId = key[2];
    return { list: (r: { period_id?: string }) => r.period_id === periodId };
  }
  if (key[1] === 'one') return { one: String(key[2]) };
  if (key[1] === 'recent') return { list: () => true };
  if (key[1] === 'cards') return { list: (r: { card_id?: string | null }) => !!r.card_id };
  return { list: () => false };
});
registerCacheRule('goal_movements', ['goalMovements'], () => ({ list: () => true }));

/** Refleja cambios recién hechos en lo que ya está en pantalla (sin esperar a la base). */
function applyToCache(ops: readonly Op[]) {
  const tables = new Set(ops.flatMap((o) => (o.kind === 'task' ? [] : [o.table])));
  for (const table of tables) {
    const entry = cacheRules.get(table);
    if (!entry) continue;
    for (const q of queryClient.getQueryCache().findAll({ queryKey: entry.prefix })) {
      const data = q.state.data;
      if (data === undefined) continue;
      const r = entry.rule(q.queryKey);
      if ('one' in r) {
        queryClient.setQueryData(
          q.queryKey,
          applyOpsToOne(data as { id: string } | null, ops, table, r.one),
        );
      } else if (Array.isArray(data)) {
        queryClient.setQueryData(
          q.queryKey,
          applyOps(
            data as { id: string }[],
            ops,
            table,
            r.list as (row: { id: string }) => boolean,
          ),
        );
      }
    }
  }
}

/** Para las consultas: lo leído de la base + lo pendiente de subir. */
export function withPending<T extends { id: string }>(
  table: OfflineTable,
  rows: readonly T[],
  accept: (row: T) => boolean = () => true,
): T[] {
  return applyOps(rows, outbox.ops(), table, accept);
}

export function withPendingOne<T extends { id: string }>(
  table: OfflineTable,
  row: T | null,
  id: string,
): T | null {
  return applyOpsToOne(row, outbox.ops(), table, id);
}

// ---------- Estado (para el aviso de arriba) ----------

export interface OfflineStatus {
  online: boolean;
  syncing: boolean;
  pending: number;
  /** Cambios que la base no aceptó en la última subida */
  rejected: number;
}

let status: OfflineStatus = { online: true, syncing: false, pending: 0, rejected: 0 };
const listeners = new Set<() => void>();

function setStatus(patch: Partial<OfflineStatus>) {
  status = { ...status, ...patch };
  for (const fn of listeners) fn();
}

export function getOfflineStatus(): OfflineStatus {
  return status;
}

export function subscribeOfflineStatus(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setOnlineStatus(online: boolean) {
  if (online !== status.online) setStatus({ online });
}

export function dismissRejected() {
  setStatus({ rejected: 0 });
}

outbox.subscribe((ops) => setStatus({ pending: pendingCount(ops) }));

// ---------- Subir ----------

export interface SyncReport {
  sent: number;
  rejected: number;
  /** true si eran cambios que esperaron a que volviera el internet */
  afterOffline: boolean;
}

/** Hubo cambios guardados sin internet que todavía no se suben. */
let waitedOffline = false;

const syncListeners = new Set<(r: SyncReport) => void>();

/** Para analítica: avisa cuando se subieron cambios hechos sin internet. */
export function onSynced(fn: (r: SyncReport) => void): () => void {
  syncListeners.add(fn);
  return () => syncListeners.delete(fn);
}

/** Sube lo pendiente si hay internet y sesión. Seguro de llamar muchas veces. */
export async function flushNow(): Promise<void> {
  await outbox.load();
  if (outbox.size === 0) return;
  if (!onlineManager.isOnline()) {
    waitedOffline = true;
    return;
  }
  // Sin sesión la base rechazaría todo: mejor esperar a que haya sesión
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  setStatus({ syncing: true });
  try {
    const res = await outbox.flush((op) => executeOp(supabase, op, tasks));
    if (res.sent > 0 || res.rejected.length > 0) {
      await queryClient.invalidateQueries();
      const report = { sent: res.sent, rejected: res.rejected.length, afterOffline: waitedOffline };
      if (outbox.size === 0) waitedOffline = false;
      for (const fn of syncListeners) fn(report);
    }
    if (res.rejected.length > 0) setStatus({ rejected: status.rejected + res.rejected.length });
  } finally {
    setStatus({ syncing: false });
  }
}

/** Cuánto esperamos a la base antes de seguir con el cambio ya guardado en el celular. */
const WAIT_MS = 8000;

/**
 * Guarda cambios en el celular, los muestra de inmediato y los sube si hay internet.
 * Sin internet regresa en seguida: se suben solos al volver la conexión.
 */
export async function offlineWrite(ops: NewOp | NewOp[]): Promise<void> {
  const created = await outbox.enqueue(ops);
  applyToCache(created);
  const flushing = flushNow().catch(() => undefined);
  if (onlineManager.isOnline()) {
    await Promise.race([flushing, new Promise((r) => setTimeout(r, WAIT_MS))]);
  }
}

/** Al cerrar sesión: lo pendiente era de esa cuenta. */
export async function clearOffline(): Promise<void> {
  await outbox.clear();
  setStatus({ rejected: 0 });
}

/** Hora actual para los registros creados en el celular. */
export function nowIso(): string {
  return new Date().toISOString();
}
