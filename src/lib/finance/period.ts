import { addDays, clampedDate, diffDays, parseISODate } from './dates';
import type { ISODate, PeriodConfig, PeriodRange } from './types';

/** Días de inicio ordenados para la configuración. */
function startDays(config: PeriodConfig): number[] {
  if (config.type === 'mensual') return [config.startDay];
  const a = Math.min(config.startDay1, config.startDay2);
  const b = Math.max(config.startDay1, config.startDay2);
  return a === b ? [a] : [a, b];
}

/** Inicios de periodo que caen en un mes dado (ya ajustados al último día). */
function startsInMonth(config: PeriodConfig, year: number, month: number): ISODate[] {
  const set = new Set(startDays(config).map((d) => clampedDate(year, month, d)));
  return [...set].sort();
}

/** Último inicio de periodo ≤ fecha */
function startOnOrBefore(config: PeriodConfig, date: ISODate): ISODate {
  const { year, month } = parseISODate(date);
  for (let back = 0; back <= 2; back++) {
    const starts = startsInMonth(config, year, month - back).filter((s) => s <= date);
    const last = starts[starts.length - 1];
    if (last) return last;
  }
  throw new Error('No se encontró inicio de periodo');
}

/** Primer inicio de periodo > fecha */
function startAfter(config: PeriodConfig, date: ISODate): ISODate {
  const { year, month } = parseISODate(date);
  for (let fwd = 0; fwd <= 2; fwd++) {
    const first = startsInMonth(config, year, month + fwd).find((s) => s > date);
    if (first) return first;
  }
  throw new Error('No se encontró siguiente periodo');
}

export function getPeriodForDate(config: PeriodConfig, date: ISODate): PeriodRange {
  const start = startOnOrBefore(config, date);
  const end = addDays(startAfter(config, start), -1);
  return { start, end };
}

export function getNextPeriod(config: PeriodConfig, period: PeriodRange): PeriodRange {
  return getPeriodForDate(config, addDays(period.end, 1));
}

export function getPreviousPeriod(config: PeriodConfig, period: PeriodRange): PeriodRange {
  return getPeriodForDate(config, addDays(period.start, -1));
}

/** Días que faltan del periodo, incluyendo hoy. */
export function daysRemaining(period: PeriodRange, today: ISODate): number {
  if (today > period.end) return 0;
  const from = today < period.start ? period.start : today;
  return diffDays(from, period.end) + 1;
}

export function periodLength(period: PeriodRange): number {
  return diffDays(period.start, period.end) + 1;
}

/**
 * Cuántos periodos hay desde el que contiene `today` hasta el que contiene `target`
 * (ambos incluidos). 0 si la fecha ya pasó.
 */
export function countPeriodsUntil(config: PeriodConfig, today: ISODate, target: ISODate): number {
  const current = getPeriodForDate(config, today);
  if (target < current.start) return 0;
  let count = 1;
  let p = current;
  while (target > p.end) {
    p = getNextPeriod(config, p);
    count++;
    if (count > 1000) break;
  }
  return count;
}

/**
 * Periodos que hay que crear desde el último guardado (exclusivo) hasta el actual.
 * Con tope para que un usuario que vuelve después de mucho no genere años de datos.
 */
export function periodsToCreate(
  config: PeriodConfig,
  lastStoredStart: ISODate | null,
  today: ISODate,
  max = 6,
): PeriodRange[] {
  const current = getPeriodForDate(config, today);
  if (!lastStoredStart) return [current];
  if (lastStoredStart >= current.start) return [];
  const out: PeriodRange[] = [];
  let p = getNextPeriod(config, getPeriodForDate(config, lastStoredStart));
  while (p.start <= current.start) {
    out.push(p);
    p = getNextPeriod(config, p);
  }
  return out.slice(-max);
}

export function periodNoun(config: PeriodConfig): 'quincena' | 'mes' {
  return config.type === 'quincenal' ? 'quincena' : 'mes';
}
