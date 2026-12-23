import { divCeil, type Cents } from '../money';
import { clampedDate, parseISODate } from './dates';
import { countPeriodsUntil } from './period';
import type { ISODate, PeriodConfig, PeriodRange } from './types';

/**
 * Gastos anuales (predial, seguro, refrendo): se aparta un poco cada periodo.
 * Por periodo = lo que falta / periodos que faltan hasta la fecha (incluye el actual),
 * redondeado hacia arriba. Lo que falta apartar este periodo va en "por pagar";
 * lo apartado sale de "en tu cuenta" (como una meta) y regresa al pagar.
 */
export interface AnnualPlan {
  periodsLeft: number;
  /** Lo que toca apartar en este periodo (se fija con lo apartado antes del periodo) */
  target: Cents;
  /** Lo que aún falta apartar este periodo (va en "por pagar") */
  due: Cents;
  /** Total apartado */
  saved: Cents;
  /** Lo que falta para el monto completo */
  missing: Cents;
  /** La fecha cae en este periodo o ya pasó: toca pagar */
  payNow: boolean;
}

export function annualPlan(args: {
  config: PeriodConfig;
  today: ISODate;
  period: PeriodRange;
  amount: Cents;
  dueDate: ISODate;
  /** Apartado en periodos anteriores */
  savedBefore: Cents;
  /** Apartado en este periodo */
  savedThisPeriod: Cents;
}): AnnualPlan {
  const saved = args.savedBefore + args.savedThisPeriod;
  const missing = Math.max(0, args.amount - saved);
  const remainingAtStart = Math.max(0, args.amount - args.savedBefore);
  const periodsLeft = Math.max(1, countPeriodsUntil(args.config, args.today, args.dueDate));
  const target = divCeil(remainingAtStart, periodsLeft);
  return {
    periodsLeft,
    target,
    due: Math.min(missing, Math.max(0, target - args.savedThisPeriod)),
    saved,
    missing,
    payNow: args.dueDate <= args.period.end,
  };
}

/** Siguiente vencimiento: un año después (29 feb → 28 feb). */
export function nextAnnualDate(date: ISODate): ISODate {
  const { year, month, day } = parseISODate(date);
  return clampedDate(year + 1, month, day);
}

/** Reparto de aguinaldo y PTU */
export interface SplitPercents {
  /** Tarjetas o deudas */
  deudas: number;
  metas: number;
  colchon: number;
  gusto: number;
}

export type SplitAmounts = { [K in keyof SplitPercents]: Cents };

export const DEFAULT_SPLIT: SplitPercents = { deudas: 40, metas: 30, colchon: 20, gusto: 10 };

/**
 * Reparte en centavos exactos: cada parte se redondea hacia abajo y lo que sobra
 * (centavos o porcentaje sin asignar) se queda en "gusto" (libre).
 */
export function splitExtra(amount: Cents, pct: SplitPercents): SplitAmounts {
  const part = (p: number) => Math.floor((amount * Math.max(0, p)) / 100);
  const deudas = part(pct.deudas);
  const metas = part(pct.metas);
  const colchon = part(pct.colchon);
  return { deudas, metas, colchon, gusto: amount - deudas - metas - colchon };
}

/** Próxima fecha con ese mes y día, desde hoy (si este año ya pasó, el siguiente). */
export function nextDateFor(month: number, day: number, today: ISODate): ISODate {
  const { year } = parseISODate(today);
  const thisYear = clampedDate(year, month, day);
  return thisYear >= today ? thisYear : clampedDate(year + 1, month, day);
}
