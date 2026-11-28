import { formatMoney, sumCents, type Cents } from '../money';
import { addDays } from './dates';
import { isOverdue } from './status';
import type { FinanceTransaction, ISODate, PeriodRange } from './types';

export interface CategoryLite {
  id: string;
  name: string;
  slug?: string | null;
}

export interface CategoryRow {
  categoryId: string;
  name: string;
  amount: Cents;
  previous: Cents;
  /** % vs periodo anterior; null si no hay con qué comparar */
  changePct: number | null;
}

export interface PeriodReport {
  income: Cents;
  expenses: Cents;
  adjustments: Cents;
  /** Ingresos − gastos ± ajustes */
  leftover: Cents;
  byCategory: CategoryRow[];
  expensesChangePct: number | null;
}

const paidExpenses = (txs: readonly FinanceTransaction[]) =>
  txs.filter((t) => t.type === 'gasto' && t.status === 'pagado');

function byCategory(txs: readonly FinanceTransaction[]): Map<string, Cents> {
  const m = new Map<string, Cents>();
  for (const t of paidExpenses(txs)) {
    const key = t.categoryId ?? 'sin_categoria';
    m.set(key, (m.get(key) ?? 0) + t.amount);
  }
  return m;
}

function pctChange(current: Cents, previous: Cents): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) * 100) / previous);
}

export function periodReport(
  current: readonly FinanceTransaction[],
  previous: readonly FinanceTransaction[] | null,
  categories: readonly CategoryLite[],
): PeriodReport {
  const income = sumCents(
    current.filter((t) => t.type === 'ingreso' && t.status === 'pagado').map((t) => t.amount),
  );
  const expenses = sumCents(paidExpenses(current).map((t) => t.amount));
  const adjustments = sumCents(
    current.filter((t) => t.type === 'ajuste' && t.status === 'pagado').map((t) => t.amount),
  );
  const cur = byCategory(current);
  const prev = previous ? byCategory(previous) : new Map<string, Cents>();
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const rows: CategoryRow[] = [...cur.entries()]
    .map(([categoryId, amount]) => {
      const p = prev.get(categoryId) ?? 0;
      return {
        categoryId,
        name: names.get(categoryId) ?? 'Sin categoría',
        amount,
        previous: p,
        changePct: previous ? pctChange(amount, p) : null,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const prevTotal = previous ? sumCents(paidExpenses(previous).map((t) => t.amount)) : 0;
  return {
    income,
    expenses,
    adjustments,
    leftover: income + adjustments - expenses,
    byCategory: rows,
    expensesChangePct: previous ? pctChange(expenses, prevTotal) : null,
  };
}

export type InsightKind = 'subida' | 'recargos' | 'vencidos' | 'metas';

export interface Insight {
  kind: InsightKind;
  title: string;
  recommendation: string;
}

export interface GoalInsightInput {
  name: string;
  balance: Cents;
  target: Cents;
  /** Apartado neto en este periodo */
  contributed: Cents;
}

export interface InsightsInput {
  periodNoun: 'quincena' | 'mes';
  period: PeriodRange;
  today: ISODate;
  categories: readonly CategoryLite[];
  current: readonly FinanceTransaction[];
  previous: readonly FinanceTransaction[] | null;
  goals: readonly GoalInsightInput[];
  /** Plantillas fijas: sus pagos (renta, luz…) no cuentan para la regla de "subida" */
  fixedTemplateIds?: readonly string[];
}

const ROUND_TO: Cents = 10_000; // $100

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

/** "Lo que vimos": máximo 3 insights por reglas (sin IA), en orden de prioridad. */
export function buildInsights(input: InsightsInput): Insight[] {
  const out: Insight[] = [];
  const nounPlural = input.periodNoun === 'quincena' ? 'quincenas' : 'meses';

  // 1. Categoría que más subió (> 20%)
  if (input.previous) {
    const fixed = new Set(input.fixedTemplateIds ?? []);
    const flexible = (txs: readonly FinanceTransaction[]) =>
      txs.filter((t) => !t.templateId || !fixed.has(t.templateId));
    const cur = byCategory(flexible(input.current));
    const prev = byCategory(flexible(input.previous));
    const recargosIds = new Set(
      input.categories.filter((c) => c.slug === 'recargos').map((c) => c.id),
    );
    let best: { id: string; pct: number; amount: Cents; prev: Cents } | null = null;
    for (const [id, amount] of cur) {
      if (recargosIds.has(id)) continue;
      const p = prev.get(id) ?? 0;
      const pct = pctChange(amount, p);
      if (pct !== null && pct > 20 && (!best || pct > best.pct))
        best = { id, pct, amount, prev: p };
    }
    if (best) {
      const name = input.categories.find((c) => c.id === best.id)?.name ?? 'Una categoría';
      const budget = Math.max(ROUND_TO, Math.round(best.prev / ROUND_TO) * ROUND_TO);
      const saving = best.amount - budget;
      out.push({
        kind: 'subida',
        title: `${name} subió ${best.pct}%`,
        recommendation:
          saving > 0
            ? `Si pones un presupuesto de ${formatMoney(budget)}, ahorrarías ~${formatMoney(saving)} por ${input.periodNoun}.`
            : `Ponerle un presupuesto de ${formatMoney(budget)} te ayuda a verlo venir.`,
      });
    }
  }

  // 2. Recargos e intereses pagados
  const recargosIds = new Set(
    input.categories.filter((c) => c.slug === 'recargos').map((c) => c.id),
  );
  const recargos = sumCents(
    paidExpenses(input.current)
      .filter((t) => t.categoryId && recargosIds.has(t.categoryId))
      .map((t) => t.amount),
  );
  if (recargos > 0) {
    out.push({
      kind: 'recargos',
      title: `Pagaste ${formatMoney(recargos)} en recargos e intereses`,
      recommendation: 'Domicilia lo que se repite o activa el aviso de las 9:00 para evitarlos.',
    });
  }

  // 3. Pagos vencidos del periodo
  const ref = input.today < input.period.end ? input.today : input.period.end;
  const overdue = input.current.filter(
    (t) =>
      t.type === 'gasto' &&
      (isOverdue(t, ref) || (input.today > input.period.end && t.status === 'pendiente')),
  ).length;
  if (overdue > 0) {
    out.push({
      kind: 'vencidos',
      title: `${overdue} ${plural(overdue, 'pago se venció', 'pagos se vencieron')}`,
      recommendation: 'Márcalos como pagados si ya salieron, o domicilia los que se repiten.',
    });
  }

  // 4. Avance de metas
  const contributed = sumCents(input.goals.map((g) => Math.max(0, g.contributed)));
  if (contributed > 0) {
    const g = [...input.goals]
      .filter((x) => x.contributed > 0 && x.balance < x.target)
      .sort((a, b) => b.contributed - a.contributed)[0];
    let recommendation = 'Vas muy bien. Sigue apartando poquito cada periodo.';
    if (g) {
      const n = Math.ceil((g.target - g.balance) / g.contributed);
      recommendation = `A este ritmo completas "${g.name}" en ${n} ${plural(n, input.periodNoun, nounPlural)}.`;
    }
    out.push({
      kind: 'metas',
      title: `Apartaste ${formatMoney(contributed)} para tus metas`,
      recommendation,
    });
  }

  return out.slice(0, 3);
}

export interface DayTotal {
  date: ISODate;
  total: Cents;
  /** Categorías del día ordenadas por monto (para los puntos de color) */
  categoryIds: string[];
}

/** Gastos pagados por día del periodo (vista Calendario). */
export function dailyTotals(txs: readonly FinanceTransaction[], period: PeriodRange): DayTotal[] {
  const out: DayTotal[] = [];
  const byDay = new Map<ISODate, Map<string, Cents>>();
  for (const t of paidExpenses(txs)) {
    if (t.date < period.start || t.date > period.end) continue;
    const m = byDay.get(t.date) ?? new Map<string, Cents>();
    const key = t.categoryId ?? 'sin_categoria';
    m.set(key, (m.get(key) ?? 0) + t.amount);
    byDay.set(t.date, m);
  }
  for (let d = period.start; d <= period.end; d = addDays(d, 1)) {
    const m = byDay.get(d);
    const entries = m ? [...m.entries()].sort((a, b) => b[1] - a[1]) : [];
    out.push({
      date: d,
      total: sumCents(entries.map((e) => e[1])),
      categoryIds: entries.map((e) => e[0]),
    });
  }
  return out;
}
