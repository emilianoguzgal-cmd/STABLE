import { sumCents, type Cents } from '../money';
import { billHistoryOf, estimateBill } from './bills';
import { addDays, diffDays, normalizeMonth, parseISODate } from './dates';
import { nextDueDate } from './schedule';
import { isCategorySpend } from './summary';
import type { FinanceTemplate, FinanceTransaction, ISODate, PeriodRange } from './types';

/**
 * Análisis (Pro): tendencia de 6 meses, comparación contra el periodo anterior,
 * lo que más cambió y cuánto esperar de los recibos variables.
 * Gasto = gasto de categoría pagado (incluye compras con tarjeta; no el pago de la tarjeta).
 */
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const spent = (t: FinanceTransaction) => isCategorySpend(t) && t.status === 'pagado';

export interface MonthKey {
  /** 'YYYY-MM' */
  key: string;
  label: string;
}

/** Los últimos `n` meses de calendario (del más viejo al actual). */
export function lastMonths(today: ISODate, n: number): MonthKey[] {
  const { year, month } = parseISODate(today);
  return Array.from({ length: n }, (_, i) => {
    const m = normalizeMonth(year, month - (n - 1 - i));
    return {
      key: `${m.year}-${String(m.month).padStart(2, '0')}`,
      label: MONTHS[m.month - 1] ?? '',
    };
  });
}

export interface CategoryTrend {
  categoryId: string;
  totals: Cents[];
  total: Cents;
}

export interface MonthlyTrend {
  months: MonthKey[];
  monthTotals: Cents[];
  /** Promedio de los meses con gasto */
  average: Cents;
  /** De mayor a menor gasto en los 6 meses */
  categories: CategoryTrend[];
}

export function monthlyTrend(
  txs: readonly FinanceTransaction[],
  today: ISODate,
  n = 6,
): MonthlyTrend {
  const months = lastMonths(today, n);
  const index = new Map(months.map((m, i) => [m.key, i]));
  const monthTotals = months.map(() => 0);
  const byCat = new Map<string, Cents[]>();
  for (const t of txs) {
    if (!spent(t)) continue;
    const i = index.get(t.date.slice(0, 7));
    if (i === undefined) continue;
    const key = t.categoryId ?? 'sin_categoria';
    const row = byCat.get(key) ?? months.map(() => 0);
    row[i] = (row[i] ?? 0) + t.amount;
    byCat.set(key, row);
    monthTotals[i] = (monthTotals[i] ?? 0) + t.amount;
  }
  const withSpend = monthTotals.filter((x) => x > 0);
  return {
    months,
    monthTotals,
    // Redondeado a pesos: es una referencia, no un monto exacto
    average: withSpend.length ? Math.round(sumCents(withSpend) / withSpend.length / 100) * 100 : 0,
    categories: [...byCat.entries()]
      .map(([categoryId, totals]) => ({ categoryId, totals, total: sumCents(totals) }))
      .sort((a, b) => b.total - a.total),
  };
}

export interface CategoryChange {
  categoryId: string;
  current: Cents;
  previous: Cents;
  diff: Cents;
  /** % de cambio; null si antes no hubo gasto */
  pct: number | null;
}

export interface PeriodComparison {
  /** Días comparados (los transcurridos del periodo actual) */
  days: number;
  current: Cents;
  previous: Cents;
  changePct: number | null;
  /** Ordenado por el cambio en pesos (mayor primero) */
  byCategory: CategoryChange[];
}

const pct = (cur: Cents, prev: Cents): number | null =>
  prev > 0 ? Math.round(((cur - prev) * 100) / prev) : null;

/**
 * Periodo actual hasta hoy contra los MISMOS días del periodo anterior
 * (día 1–5 contra día 1–5), para que la comparación sea justa a mitad de periodo.
 */
export function comparePeriodsToDate(
  txs: readonly FinanceTransaction[],
  current: PeriodRange,
  previous: PeriodRange | null,
  today: ISODate,
): PeriodComparison {
  const end = today < current.end ? today : current.end;
  const days = diffDays(current.start, end) + 1;
  const prevEnd = previous ? addDays(previous.start, days - 1) : null;
  const cur = new Map<string, Cents>();
  const prev = new Map<string, Cents>();
  for (const t of txs) {
    if (!spent(t)) continue;
    const key = t.categoryId ?? 'sin_categoria';
    if (t.date >= current.start && t.date <= end) cur.set(key, (cur.get(key) ?? 0) + t.amount);
    else if (previous && prevEnd && t.date >= previous.start && t.date <= prevEnd)
      prev.set(key, (prev.get(key) ?? 0) + t.amount);
  }
  const ids = new Set([...cur.keys(), ...prev.keys()]);
  const byCategory = [...ids]
    .map((categoryId) => {
      const c = cur.get(categoryId) ?? 0;
      const p = prev.get(categoryId) ?? 0;
      return { categoryId, current: c, previous: p, diff: c - p, pct: pct(c, p) };
    })
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const totalCur = sumCents([...cur.values()]);
  const totalPrev = sumCents([...prev.values()]);
  return {
    days,
    current: totalCur,
    previous: totalPrev,
    changePct: previous ? pct(totalCur, totalPrev) : null,
    byCategory,
  };
}

/** Las `n` categorías que más cambiaron (en pesos, subida o bajada). */
export function topChanges(c: PeriodComparison, n = 3): CategoryChange[] {
  return c.byCategory.filter((x) => x.diff !== 0).slice(0, n);
}

export type ForecastBasis = 'temporada' | 'recientes' | 'capturado';

export interface BillForecast {
  templateId: string;
  name: string;
  nextDate: ISODate;
  amount: Cents;
  /** De dónde sale: mismo bimestre del año pasado, últimos recibos o lo capturado */
  basis: ForecastBasis;
  /** Último recibo pagado */
  last: Cents | null;
}

const bimester = (iso: ISODate) => Math.ceil(parseISODate(iso).month / 2);

/** Cuánto esperar del siguiente recibo de cada recibo variable activo (luz, agua, gas). */
export function billForecast(
  templates: readonly FinanceTemplate[],
  txs: readonly FinanceTransaction[],
  today: ISODate,
): BillForecast[] {
  const out: BillForecast[] = [];
  for (const t of templates) {
    if (t.kind !== 'recibo' || t.isActive === false || !t.schedule) continue;
    const nextDate = nextDueDate(t.schedule, today);
    if (!nextDate) continue;
    const history = billHistoryOf(
      t.id,
      txs.map((x) => ({ ...x, type: x.type, status: x.status })),
    );
    const year = parseISODate(nextDate).year;
    const seasonal = history.some(
      (h) =>
        h.date < nextDate &&
        parseISODate(h.date).year === year - 1 &&
        bimester(h.date) === bimester(nextDate),
    );
    const basis: ForecastBasis = seasonal
      ? 'temporada'
      : history.some((h) => h.date < nextDate)
        ? 'recientes'
        : 'capturado';
    out.push({
      templateId: t.id,
      name: t.name,
      nextDate,
      amount: estimateBill({ dueDate: nextDate, history, fallback: t.amount }),
      basis,
      last: history.length ? (history[history.length - 1]?.amount ?? null) : null,
    });
  }
  return out.sort((a, b) => a.nextDate.localeCompare(b.nextDate));
}
