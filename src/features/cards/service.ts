import type { TransactionRow } from '@/features/data/mappers';
import type { CardPayment, CardPurchase, CreditCard, ISODate } from '@/lib/finance';
import { assertCents, type Cents } from '@/lib/money';
import { supabase, type Tables } from '@/lib/supabase/client';
import { ok } from '@/lib/supabase/result';

/** Tarjetas: conversión de filas y cambios en la base (sin React, para poder probarlo). */
export type CardRow = Tables<'credit_cards'>;

export const toCreditCard = (r: CardRow): CreditCard => ({
  id: r.id,
  name: r.name,
  cutDay: r.cut_day,
  dueDay: r.due_day,
  creditLimit: r.credit_limit,
});

export function toCardPurchase(r: TransactionRow): CardPurchase | null {
  if (!r.card_id || r.card_kind !== 'compra' || r.status === 'descartado') return null;
  return { id: r.id, cardId: r.card_id, amount: r.amount, date: r.date, msiMonths: r.msi_months };
}

export function toCardPayment(r: TransactionRow): CardPayment | null {
  if (!r.card_id || r.card_kind !== 'pago' || !r.card_statement || r.status === 'descartado')
    return null;
  return {
    id: r.id,
    cardId: r.card_id,
    amount: r.amount,
    statementCut: r.card_statement,
    date: r.date,
  };
}

// ---------------------------------------------------------------------------
// Cambios
// ---------------------------------------------------------------------------

export interface CardInput {
  name: string;
  bank: string;
  cutDay: number;
  dueDay: number;
  creditLimit: Cents | null;
}

export async function saveCard(userId: string, id: string | null, v: CardInput): Promise<void> {
  const row = {
    name: v.name.trim().slice(0, 40),
    bank: v.bank.trim().slice(0, 40) || null,
    cut_day: v.cutDay,
    due_day: v.dueDay,
    credit_limit: v.creditLimit && v.creditLimit > 0 ? assertCents(v.creditLimit) : null,
  };
  if (id) {
    ok(await supabase.from('credit_cards').update(row).eq('id', id));
  } else {
    ok(await supabase.from('credit_cards').insert({ ...row, user_id: userId }));
  }
}

/** Quitar una tarjeta: se desactiva (sus compras y pagos quedan en el historial). */
export async function deactivateCard(id: string): Promise<void> {
  ok(await supabase.from('credit_cards').update({ is_active: false }).eq('id', id));
}

/** Pagar un estado de cuenta: sale de la cuenta hoy, en el periodo actual. */
export async function payStatement(args: {
  userId: string;
  periodId: string;
  card: CardRow;
  statementCut: ISODate;
  amount: Cents;
  categoryId: string | null;
  date: ISODate;
}): Promise<void> {
  ok(
    await supabase.from('transactions').insert({
      user_id: args.userId,
      period_id: args.periodId,
      type: 'gasto',
      amount: assertCents(args.amount),
      status: 'pagado',
      date: args.date,
      paid_at: new Date().toISOString(),
      category_id: args.categoryId,
      card_id: args.card.id,
      card_kind: 'pago',
      card_statement: args.statementCut,
      note: `Pago ${args.card.name}`.slice(0, 200),
    }),
  );
}
