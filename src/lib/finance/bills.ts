import type { Cents } from '../money';
import { parseISODate } from './dates';
import type { FinanceTemplate, FinanceTransaction, ISODate, TemplateKind } from './types';

/** Fijos y recibos variables tienen fecha de pago; los presupuestos no. */
export function isScheduledKind(kind: TemplateKind): boolean {
  return kind === 'fijo' || kind === 'recibo';
}

export interface BillPayment {
  date: ISODate;
  amount: Cents;
}

/** Recibos ya pagados (monto real) de un recibo variable, del más viejo al más nuevo. */
/** Lo mínimo de una transacción que se necesita para el historial. */
type TxLike = Pick<FinanceTransaction, 'templateId' | 'amount' | 'date'> & {
  type: string;
  status: string;
};

export function billHistoryOf(templateId: string, transactions: readonly TxLike[]): BillPayment[] {
  return transactions
    .filter(
      (t) =>
        t.templateId === templateId && t.type === 'gasto' && t.status === 'pagado' && t.amount > 0,
    )
    .map((t) => ({ date: t.date, amount: t.amount }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const bimester = (iso: ISODate) => Math.ceil(parseISODate(iso).month / 2);
const average = (xs: readonly Cents[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

/**
 * Monto estimado de un recibo variable (luz, agua, gas):
 * 1. Si hay recibos del mismo bimestre del año anterior, su promedio (capta que la luz sube en verano).
 * 2. Si no, el promedio de los últimos 3 recibos pagados.
 * 3. Si no hay ninguno, el monto que capturó el usuario.
 */
export function estimateBill(args: {
  dueDate: ISODate;
  history: readonly BillPayment[];
  fallback: Cents;
}): Cents {
  const { year } = parseISODate(args.dueDate);
  const past = args.history.filter((h) => h.date < args.dueDate);
  const lastYear = past.filter(
    (h) => parseISODate(h.date).year === year - 1 && bimester(h.date) === bimester(args.dueDate),
  );
  if (lastYear.length > 0) return average(lastYear.map((h) => h.amount));
  const recent = [...past]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-3);
  if (recent.length > 0) return average(recent.map((h) => h.amount));
  return args.fallback;
}

/** Monto con el que se crea o proyecta un vencimiento: el estimado si es recibo variable. */
export function dueAmount(
  template: Pick<FinanceTemplate, 'kind' | 'amount'>,
  dueDate: ISODate,
  history: readonly BillPayment[] | undefined,
): Cents {
  if (template.kind !== 'recibo') return template.amount;
  return estimateBill({ dueDate, history: history ?? [], fallback: template.amount });
}

/** Tras pagar un recibo con su monto real, los pendientes de ese recibo cuyo estimado cambió. */
export function reestimatePendingBills(args: {
  template: Pick<FinanceTemplate, 'id' | 'kind' | 'amount'>;
  transactions: readonly FinanceTransaction[];
}): { id: string; amount: Cents }[] {
  if (args.template.kind !== 'recibo') return [];
  const history = billHistoryOf(args.template.id, args.transactions);
  return args.transactions
    .filter(
      (t) => t.templateId === args.template.id && t.type === 'gasto' && t.status === 'pendiente',
    )
    .map((t) => ({ id: t.id, before: t.amount, amount: dueAmount(args.template, t.date, history) }))
    .filter((u) => u.amount !== u.before)
    .map(({ id, amount }) => ({ id, amount }));
}
