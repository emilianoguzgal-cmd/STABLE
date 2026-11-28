import { sumCents, type Cents } from '../money';
import { monthStep, nextDueDate } from './schedule';
import type { FinanceTemplate, FinanceTransaction, ISODate } from './types';

/** Monto anual de una plantilla fija según su frecuencia (centavos enteros). */
export function annualAmount(t: FinanceTemplate): Cents {
  const s = t.schedule;
  if (!s) return 0;
  if (s.frequency === 'semanal') return t.amount * 52;
  if (s.frequency === 'quincenal') return t.amount * 24;
  const step = monthStep(s) ?? 1;
  return Math.round((t.amount * 12) / step);
}

export interface SubscriptionItem {
  templateId: string;
  name: string;
  amount: Cents;
  nextCharge: ISODate | null;
  monthly: Cents;
  annual: Cents;
  isAutopay: boolean;
  /** Aviso si el monto cambió respecto al cobro anterior */
  priceChange: { previous: Cents; current: Cents } | null;
}

export function subscriptionsSummary(
  templates: readonly FinanceTemplate[],
  transactions: readonly FinanceTransaction[],
  today: ISODate,
): { items: SubscriptionItem[]; totalMonthly: Cents; totalAnnual: Cents } {
  const items = templates
    .filter((t) => t.kind === 'fijo' && t.isActive !== false)
    .map((t) => {
      const charges = transactions
        .filter((x) => x.templateId === t.id && x.type === 'gasto' && x.status !== 'descartado')
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      const [last, prev] = charges;
      const priceChange =
        last && prev && last.amount !== prev.amount
          ? { previous: prev.amount, current: last.amount }
          : null;
      const annual = annualAmount(t);
      // Próximo cobro: después de hoy (el de hoy o antes ya está en el periodo)
      const nextCharge = t.schedule ? nextDueDate(t.schedule, today) : null;
      return {
        templateId: t.id,
        name: t.name,
        amount: t.amount,
        nextCharge,
        monthly: Math.round(annual / 12),
        annual,
        isAutopay: t.isAutopay ?? false,
        priceChange,
      };
    })
    .sort((a, b) => ((a.nextCharge ?? '9') < (b.nextCharge ?? '9') ? -1 : 1));
  const totalAnnual = sumCents(items.map((i) => i.annual));
  return { items, totalAnnual, totalMonthly: Math.round(totalAnnual / 12) };
}
