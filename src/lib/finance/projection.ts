import { sumCents, type Cents } from '../money';
import { addDays, diffDays, parseISODate } from './dates';
import { computePeriodSummary, isCashExpense } from './summary';
import type { ISODate, SummaryInput } from './types';

/** Mínimos para proyectar: si no se cumplen, no se muestra nada. */
export const PROJECTION_MIN_DAYS = 3;
export const PROJECTION_MIN_TX = 3;

export interface RunOut {
  date: ISODate;
  /** Día del mes ("te quedas sin dinero el día 27") */
  day: number;
  /** Ritmo de gasto variable por día (redondeado) */
  perDay: Cents;
}

/**
 * Con el ritmo de gasto variable del periodo (gastos sueltos + lo que se pasó de los
 * presupuestos), ¿el Saldo libre llega a cero antes de que termine el periodo?
 * No cuentan gastos fijos, recibos, compras con tarjeta (se pagan después) ni pagos de tarjeta.
 */
export function projectRunOut(input: SummaryInput): RunOut | null {
  const summary = computePeriodSummary(input);
  if (summary.saldoLibre <= 0) return null;

  const elapsed = diffDays(input.period.start, input.today) + 1;
  if (elapsed < PROJECTION_MIN_DAYS) return null;
  if (input.today >= input.period.end) return null;

  const variableIds = new Set(input.variableTemplates.map((t) => t.id));
  const paid = input.transactions.filter(
    (t) =>
      isCashExpense(t) &&
      t.status === 'pagado' &&
      t.cardKind !== 'pago' &&
      t.date >= input.period.start &&
      t.date <= input.today,
  );
  const sueltos = paid.filter((t) => !t.templateId);
  const onBudgets = paid.filter((t) => !!t.templateId && variableIds.has(t.templateId));
  if (sueltos.length + onBudgets.length < PROJECTION_MIN_TX) return null;

  const overBudget = sumCents(summary.variables.map((v) => v.overBy));
  const burn = sumCents(sueltos.map((t) => t.amount)) + overBudget;
  if (burn <= 0) return null;

  // Días hasta llegar a cero: ceil(saldo / (burn / elapsed)) sin floats
  const daysToZero = Math.ceil((summary.saldoLibre * elapsed) / burn);
  const date = addDays(input.today, daysToZero);
  if (date > input.period.end) return null;
  return { date, day: parseISODate(date).day, perDay: Math.round(burn / elapsed) };
}
