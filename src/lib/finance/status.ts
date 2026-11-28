import { diffDays } from './dates';
import type { DisplayStatus, FinanceTransaction, ISODate } from './types';

export function isOverdue(
  tx: Pick<FinanceTransaction, 'status' | 'date'>,
  today: ISODate,
): boolean {
  return tx.status === 'pendiente' && tx.date < today;
}

/** "vencido" = pendiente con fecha pasada (no se guarda, se calcula). */
export function displayStatus(
  tx: Pick<FinanceTransaction, 'status' | 'date'>,
  today: ISODate,
): DisplayStatus {
  if (isOverdue(tx, today)) return 'vencido';
  return tx.status;
}

export type ChipTone = 'neutral' | 'warning' | 'danger';

export function dueChip(date: ISODate, today: ISODate): { label: string; tone: ChipTone } {
  const d = diffDays(today, date);
  if (d < 0) return { label: 'Vencido', tone: 'danger' };
  if (d === 0) return { label: 'Hoy', tone: 'warning' };
  if (d === 1) return { label: 'Mañana', tone: 'warning' };
  return { label: `En ${d} días`, tone: 'neutral' };
}
