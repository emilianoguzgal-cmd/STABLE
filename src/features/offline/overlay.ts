/**
 * Aplica los cambios pendientes (aún sin subir) sobre los datos guardados o recién leídos,
 * para que la app muestre lo que el usuario hizo aunque todavía no llegue a la base.
 * Sin React Native.
 */
import { LWW_TABLES, matches, type OfflineTable, type Op } from './outbox';

type WithId = { id: string };

export function applyOps<T extends WithId>(
  rows: readonly T[],
  ops: readonly Op[],
  table: OfflineTable,
  /** Si un registro nuevo pertenece a esta lista (p. ej. el mismo periodo) */
  accept: (row: T) => boolean = () => true,
): T[] {
  let out = [...rows];
  for (const op of ops) {
    if (op.kind === 'task' || op.table !== table) continue;
    if (op.kind === 'insert') {
      const row = op.row as unknown as T;
      if (out.some((r) => r.id === row.id)) continue; // ya llegó a la base
      if (accept(row)) out = [row, ...out];
    } else if (op.kind === 'update') {
      out = out.map((r) =>
        r.id === op.rowId && matches(r as Record<string, unknown>, op.match)
          ? ({ ...r, ...op.patch, ...(LWW_TABLES.has(table) ? { updated_at: op.at } : {}) } as T)
          : r,
      );
    } else {
      out = out.filter((r) => r.id !== op.rowId);
    }
  }
  return out;
}

/** Lo mismo para un solo registro (pantalla de detalle). */
export function applyOpsToOne<T extends WithId>(
  row: T | null,
  ops: readonly Op[],
  table: OfflineTable,
  id: string,
): T | null {
  const base: T[] = row ? [row] : [];
  const res = applyOps(base, ops, table, (r) => r.id === id);
  return res.find((r) => r.id === id) ?? null;
}

/** Cuántos cambios hay sin subir. */
export function pendingCount(ops: readonly Op[]): number {
  return ops.filter((o) => o.kind !== 'task').length;
}
