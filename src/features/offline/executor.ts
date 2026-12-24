/**
 * Sube un cambio de la cola a Supabase. Sin React Native (recibe el cliente).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { LWW_TABLES, type ExecResult, type Op } from './outbox';

export type TaskRunner = (args: Record<string, unknown>) => Promise<void>;

interface Res {
  error: { message: string; code?: string } | null;
  status: number;
}

/**
 * Sin respuesta (0), sesión vencida (401), demasiadas peticiones (429) o error del servidor (5xx):
 * se reintenta después. Cualquier otro error es un rechazo de la base (permisos, datos inválidos).
 */
export function classify(res: Res): ExecResult {
  if (!res.error) return 'ok';
  if (res.status === 0 || res.status === 401 || res.status === 429 || res.status >= 500) {
    return 'network';
  }
  return 'rejected';
}

/** Para tareas: los errores de red de fetch no traen código de Postgres. */
export function looksLikeNetworkError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /network|fetch|timeout|timed out|abort|offline|internet/i.test(msg);
}

export async function executeOp(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: SupabaseClient<any>,
  op: Op,
  tasks: Record<string, TaskRunner> = {},
): Promise<ExecResult> {
  switch (op.kind) {
    case 'insert':
      // Reintentar nunca duplica: si ya existe ese id, no hace nada
      return classify(
        await client.from(op.table).upsert(op.row, { onConflict: 'id', ignoreDuplicates: true }),
      );
    case 'update': {
      let q = client
        .from(op.table)
        .update({ ...op.patch, ...(LWW_TABLES.has(op.table) ? { updated_at: op.at } : {}) })
        .eq('id', op.rowId);
      for (const [k, v] of Object.entries(op.match ?? {})) q = q.eq(k, v as string);
      return classify(await q);
    }
    case 'delete':
      return classify(await client.from(op.table).delete().eq('id', op.rowId));
    case 'task': {
      const run = tasks[op.name];
      if (!run) return 'rejected';
      try {
        await run(op.args);
        return 'ok';
      } catch (e) {
        return looksLikeNetworkError(e) ? 'network' : 'rejected';
      }
    }
  }
}
