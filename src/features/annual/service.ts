import { nextAnnualDate, type ISODate } from '@/lib/finance';
import { assertCents, type Cents } from '@/lib/money';
import { supabase, type Tables } from '@/lib/supabase/client';
import { ok } from '@/lib/supabase/result';

/** Gastos anuales: cambios en la base (sin React, para poder probarlo). */
export type AnnualRow = Tables<'annual_expenses'>;
export type SetAsideRow = Tables<'annual_set_asides'>;

export interface AnnualInput {
  name: string;
  amount: Cents;
  dueDate: ISODate;
  categoryId: string | null;
}

export async function saveAnnual(userId: string, id: string | null, v: AnnualInput) {
  const row = {
    name: v.name.trim().slice(0, 60),
    amount: assertCents(v.amount),
    due_date: v.dueDate,
    category_id: v.categoryId,
  };
  if (id) ok(await supabase.from('annual_expenses').update(row).eq('id', id));
  else ok(await supabase.from('annual_expenses').insert({ ...row, user_id: userId }));
}

/** Apartar (+) o usar (−) dinero de un gasto anual en el periodo actual. */
export async function moveAnnual(args: {
  userId: string;
  expenseId: string;
  periodId: string;
  amount: Cents;
}): Promise<void> {
  if (args.amount === 0) return;
  ok(
    await supabase.from('annual_set_asides').insert({
      user_id: args.userId,
      annual_expense_id: args.expenseId,
      period_id: args.periodId,
      amount: assertCents(args.amount),
    }),
  );
}

/**
 * Pagar con lo apartado: el gasto sale de la cuenta, lo apartado regresa
 * (efecto neto: solo lo que faltó) y la fecha pasa al año siguiente.
 */
export async function payAnnual(args: {
  userId: string;
  periodId: string;
  expense: AnnualRow;
  amountPaid: Cents;
  saved: Cents;
  date: ISODate;
}): Promise<void> {
  ok(
    await supabase.from('transactions').insert({
      user_id: args.userId,
      period_id: args.periodId,
      type: 'gasto',
      amount: assertCents(args.amountPaid),
      status: 'pagado',
      date: args.date,
      paid_at: new Date().toISOString(),
      category_id: args.expense.category_id,
      note: args.expense.name.slice(0, 200),
    }),
  );
  if (args.saved > 0) {
    await moveAnnual({
      userId: args.userId,
      expenseId: args.expense.id,
      periodId: args.periodId,
      amount: -args.saved,
    });
  }
  ok(
    await supabase
      .from('annual_expenses')
      .update({ due_date: nextAnnualDate(args.expense.due_date) })
      .eq('id', args.expense.id),
  );
}

/** Quitar: regresa lo apartado (si hay) y lo desactiva. */
export async function removeAnnual(args: {
  userId: string;
  periodId: string;
  expense: AnnualRow;
  saved: Cents;
}): Promise<void> {
  if (args.saved > 0) {
    await moveAnnual({
      userId: args.userId,
      expenseId: args.expense.id,
      periodId: args.periodId,
      amount: -args.saved,
    });
  }
  ok(await supabase.from('annual_expenses').update({ is_active: false }).eq('id', args.expense.id));
}
