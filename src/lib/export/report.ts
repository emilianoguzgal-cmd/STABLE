import { isCategorySpend } from '../finance/summary';
import { normalizeMonth, parseISODate } from '../finance/dates';
import type { FinanceTransaction, GoalMovement, ISODate } from '../finance/types';
import { formatMoney, sumCents, type Cents } from '../money';

/** Resumen de un mes de calendario para el PDF (Pro). */
export interface MonthSummary {
  income: Cents;
  /** Gasto de categoría pagado (incluye compras con tarjeta; no el pago de la tarjeta) */
  spent: Cents;
  /** Neto apartado a metas en el mes */
  saved: Cents;
  /** Ingresos − gastos */
  diff: Cents;
  /** Por pagar que quedó pendiente con fecha del mes */
  pending: Cents;
  byCategory: { name: string; amount: Cents; pct: number }[];
  /** Movimientos del mes (sin descartados) */
  count: number;
}

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** '2026-12' → 'diciembre 2026' */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${y}`;
}

/** Los últimos `n` meses, del actual hacia atrás ('YYYY-MM'). */
export function recentMonths(today: ISODate, n: number): string[] {
  const { year, month } = parseISODate(today);
  return Array.from({ length: n }, (_, i) => {
    const d = normalizeMonth(year, month - i);
    return `${d.year}-${String(d.month).padStart(2, '0')}`;
  });
}

export function monthSummary(args: {
  transactions: readonly FinanceTransaction[];
  goalMovements: readonly GoalMovement[];
  month: string;
  categoryName: (id: string) => string;
}): MonthSummary {
  const inMonth = args.transactions.filter(
    (t) => t.date.startsWith(args.month) && t.status !== 'descartado',
  );
  const paid = inMonth.filter((t) => t.status === 'pagado');
  const income = sumCents(paid.filter((t) => t.type === 'ingreso').map((t) => t.amount));
  const spending = paid.filter(isCategorySpend);
  const spent = sumCents(spending.map((t) => t.amount));
  const byCat = new Map<string, Cents>();
  for (const t of spending) {
    const name = t.categoryId ? args.categoryName(t.categoryId) : 'Sin categoría';
    byCat.set(name, (byCat.get(name) ?? 0) + t.amount);
  }
  const saved = sumCents(
    args.goalMovements.filter((g) => g.createdAt?.startsWith(args.month)).map((g) => g.amount),
  );
  return {
    income,
    spent,
    saved,
    diff: income - spent,
    pending: sumCents(
      inMonth.filter((t) => t.type === 'gasto' && t.status === 'pendiente').map((t) => t.amount),
    ),
    byCategory: [...byCat.entries()]
      .map(([name, amount]) => ({
        name,
        amount,
        pct: spent > 0 ? Math.round((amount * 100) / spent) : 0,
      }))
      .sort((a, b) => b.amount - a.amount),
    count: inMonth.length,
  };
}

export interface ReportMovement {
  date: ISODate;
  concept: string;
  category: string;
  /** Con signo: gasto negativo */
  amount: Cents;
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const shortDate = (iso: ISODate) => {
  const { month, day } = parseISODate(iso);
  return `${day} ${MONTHS[month - 1]?.slice(0, 3)}`;
};

/** HTML del PDF: limpio, una página de resumen y la lista de movimientos. */
export function monthReportHtml(args: {
  month: string;
  summary: MonthSummary;
  movements: readonly ReportMovement[];
  accent: string;
}): string {
  const { summary: s } = args;
  const money = (c: Cents) => esc(formatMoney(c));
  const kpi = (label: string, value: Cents) =>
    `<div class="kpi"><div class="label">${label}</div><div class="value">${money(value)}</div></div>`;
  const cats = s.byCategory
    .map(
      (c) =>
        `<tr><td>${esc(c.name)}</td><td class="bar"><span style="width:${Math.max(2, c.pct)}%"></span></td><td class="num">${c.pct}%</td><td class="num">${money(c.amount)}</td></tr>`,
    )
    .join('');
  const rows = args.movements
    .map(
      (m) =>
        `<tr><td>${esc(shortDate(m.date))}</td><td>${esc(m.concept)}</td><td>${esc(m.category)}</td><td class="num">${money(m.amount)}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>STABL · ${esc(monthLabel(args.month))}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #14232E; margin: 32px; font-size: 12px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 14px; margin: 24px 0 8px; }
  .brand { color: #52626F; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; }
  .top { border-top: 6px solid ${esc(args.accent)}; padding-top: 16px; }
  .kpis { display: flex; gap: 12px; margin-top: 16px; }
  .kpi { flex: 1; background: #F5F8FA; border-radius: 10px; padding: 12px; }
  .label { color: #52626F; font-size: 11px; }
  .value { font-size: 18px; font-weight: 700; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 6px 4px; border-bottom: 1px solid #DDE5EB; text-align: left; vertical-align: middle; }
  th { color: #52626F; font-weight: 600; font-size: 11px; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .bar { width: 35%; }
  .bar span { display: block; height: 8px; border-radius: 4px; background: #0F6A99; }
  .note { color: #52626F; font-size: 10px; margin-top: 24px; }
  tr { page-break-inside: avoid; }
</style></head><body>
<div class="top">
  <div class="brand">STABL</div>
  <h1>Resumen de ${esc(monthLabel(args.month))}</h1>
  <div class="kpis">
    ${kpi('Ingresos', s.income)}${kpi('Gastos', s.spent)}${kpi('A metas', s.saved)}${kpi('Diferencia', s.diff)}
  </div>
</div>
${s.pending > 0 ? `<p>Quedó por pagar: <b>${money(s.pending)}</b></p>` : ''}
${cats ? `<h2>Gastos por categoría</h2><table>${cats}</table>` : ''}
<h2>Movimientos (${s.count})</h2>
<table><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th class="num">Monto</th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">Montos en pesos mexicanos. Los gastos con tarjeta cuentan cuando compras; el pago de la tarjeta no se suma otra vez.</p>
</body></html>`;
}
