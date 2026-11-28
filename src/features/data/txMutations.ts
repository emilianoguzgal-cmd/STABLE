import type { IncomeTag } from '@/lib/finance';
import { todayIn } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { assertCents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import type { TransactionRow } from './mappers';

/** Marcar pagado (opcionalmente con otro monto, p. ej. si el recibo cambió). */
export async function markPaid(tx: TransactionRow, amount?: Cents): Promise<void> {
  ok(
    await supabase
      .from('transactions')
      .update({
        status: 'pagado',
        paid_at: new Date().toISOString(),
        ...(amount !== undefined ? { amount: assertCents(amount) } : {}),
      })
      .eq('id', tx.id)
      .eq('status', 'pendiente'),
  );
}

export async function revertToPending(tx: TransactionRow): Promise<void> {
  ok(
    await supabase
      .from('transactions')
      .update({ status: 'pendiente', paid_at: null })
      .eq('id', tx.id),
  );
}

export async function discardTx(tx: TransactionRow): Promise<void> {
  ok(await supabase.from('transactions').update({ status: 'descartado' }).eq('id', tx.id));
}

/** Solo para movimientos capturados a mano (los generados se descartan, no se borran). */
export async function deleteManualTx(tx: TransactionRow): Promise<void> {
  if (tx.dedupe_key) {
    await discardTx(tx);
    return;
  }
  ok(await supabase.from('transactions').delete().eq('id', tx.id));
}

export async function updateTx(
  id: string,
  patch: { amount?: Cents; note?: string | null; category_id?: string | null; date?: string },
): Promise<void> {
  if (patch.amount !== undefined) assertCents(patch.amount);
  ok(await supabase.from('transactions').update(patch).eq('id', id));
}

/**
 * Ajuste de saldo: se guarda como transacción "ajuste" (+ o −) con nota.
 * Nunca se sobrescribe un número.
 */
export async function addAdjustment(args: {
  userId: string;
  periodId: string;
  amount: Cents;
  note: string;
}): Promise<void> {
  if (args.amount === 0) return;
  ok(
    await supabase.from('transactions').insert({
      user_id: args.userId,
      period_id: args.periodId,
      type: 'ajuste',
      amount: assertCents(args.amount),
      status: 'pagado',
      date: todayIn(),
      paid_at: new Date().toISOString(),
      note: args.note.trim().slice(0, 200) || 'Ajuste de saldo',
    }),
  );
}

/** Gasto suelto o contra una plantilla variable: se guarda como pagado. */
export async function addExpense(args: {
  userId: string;
  periodId: string;
  amount: Cents;
  categoryId: string | null;
  templateId: string | null;
  note: string | null;
  date?: string;
}): Promise<TransactionRow> {
  return must(
    await supabase
      .from('transactions')
      .insert({
        user_id: args.userId,
        period_id: args.periodId,
        type: 'gasto',
        amount: assertCents(args.amount),
        status: 'pagado',
        date: args.date ?? todayIn(),
        paid_at: new Date().toISOString(),
        category_id: args.categoryId,
        template_id: args.templateId,
        note: args.note?.trim() ? args.note.trim().slice(0, 200) : null,
      })
      .select()
      .single(),
  );
}

/** Ingreso extra (bono, aguinaldo, PTU…) o ingreso real del variable. */
export async function addIncome(args: {
  userId: string;
  periodId: string;
  amount: Cents;
  tag: IncomeTag;
  note: string | null;
}): Promise<void> {
  ok(
    await supabase.from('transactions').insert({
      user_id: args.userId,
      period_id: args.periodId,
      type: 'ingreso',
      amount: assertCents(args.amount),
      status: 'pagado',
      date: todayIn(),
      paid_at: new Date().toISOString(),
      income_tag: args.tag,
      note: args.note?.trim() ? args.note.trim().slice(0, 200) : null,
    }),
  );
}
