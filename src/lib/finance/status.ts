import { diffDays, formatShortDate, isWithin } from './dates';
import type { DisplayStatus, FinanceTransaction, ISODate, PeriodRange } from './types';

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

/**
 * Texto de un pago en la lista "Pagados".
 * Un pendiente que se pasó desde otro periodo y se pagó en este cuenta aquí (el dinero salió
 * en este periodo), pero se muestra como atrasado para que no parezca de otro periodo.
 */
export function paidLabel(
  tx: { date: ISODate; paidOn: ISODate | null },
  period: PeriodRange,
): { late: boolean; label: string } {
  if (isWithin(tx.date, period.start, period.end)) {
    return { late: false, label: formatShortDate(tx.date) };
  }
  const due = `Vencía el ${formatShortDate(tx.date)}`;
  return {
    late: true,
    label: tx.paidOn ? `${due} · pagado ${formatShortDate(tx.paidOn)}` : due,
  };
}
