import * as Crypto from 'expo-crypto';

import { nowIso, offlineWrite, registerTask } from '@/features/offline/runtime';
import type { ForeignCurrency, IncomeTag } from '@/lib/finance';
import { reestimatePendingBills, todayIn } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { assertCents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import { toFinanceTemplate, toFinanceTx, type TransactionRow } from './mappers';

/*
 * Todo lo de este archivo funciona sin internet: el cambio se guarda en el celular,
 * se ve de inmediato y se sube solo al volver la conexión (ver features/offline).
 * Los registros nuevos llevan un id generado en el celular para que reintentar no duplique.
 */

/** Registro completo para mostrarlo antes de que llegue a la base. */
function newTxRow(
  fields: Pick<TransactionRow, 'user_id' | 'period_id' | 'type' | 'amount' | 'date'> &
    Partial<TransactionRow>,
): TransactionRow {
  const now = nowIso();
  return {
    id: Crypto.randomUUID(),
    status: 'pagado',
    paid_at: now,
    category_id: null,
    template_id: null,
    note: null,
    income_tag: null,
    dedupe_key: null,
    card_id: null,
    card_kind: null,
    card_statement: null,
    msi_months: null,
    currency: null,
    original_amount: null,
    fx_rate_micro: null,
    created_at: now,
    updated_at: now,
    ...fields,
  };
}

/** Marcar pagado (opcionalmente con otro monto, p. ej. si el recibo cambió). */
export async function markPaid(tx: TransactionRow, amount?: Cents): Promise<void> {
  await offlineWrite({
    kind: 'update',
    table: 'transactions',
    rowId: tx.id,
    patch: {
      status: 'pagado',
      paid_at: nowIso(),
      ...(amount !== undefined ? { amount: assertCents(amount) } : {}),
    },
    match: { status: 'pendiente' },
  });
}

/**
 * Pagar un recibo variable con su monto real y volver a estimar sus siguientes pendientes
 * (el estimado depende de los recibos ya pagados; se recalcula al subir).
 */
export async function payBill(tx: TransactionRow, amount: Cents): Promise<void> {
  await offlineWrite([
    {
      kind: 'update',
      table: 'transactions',
      rowId: tx.id,
      patch: { status: 'pagado', paid_at: nowIso(), amount: assertCents(amount) },
      match: { status: 'pendiente' },
    },
    ...(tx.template_id
      ? [{ kind: 'task' as const, name: 'reestimateBills', args: { templateId: tx.template_id } }]
      : []),
  ]);
}

registerTask('reestimateBills', (args) => reestimateBills(String(args.templateId)));

/** Recalcula el monto estimado de los recibos pendientes de una plantilla tipo recibo. */
export async function reestimateBills(templateId: string | null): Promise<void> {
  if (!templateId) return;
  const tpl = must(
    await supabase.from('expense_templates').select('*').eq('id', templateId).maybeSingle(),
  );
  if (!tpl || tpl.kind !== 'recibo') return;
  const txs = must(
    await supabase
      .from('transactions')
      .select('*')
      .eq('template_id', templateId)
      .in('status', ['pagado', 'pendiente']),
  );
  const updates = reestimatePendingBills({
    template: toFinanceTemplate(tpl),
    transactions: txs.map(toFinanceTx),
  });
  for (const u of updates) {
    ok(
      await supabase
        .from('transactions')
        .update({ amount: assertCents(u.amount) })
        .eq('id', u.id)
        .eq('status', 'pendiente'),
    );
  }
}

export async function revertToPending(tx: TransactionRow): Promise<void> {
  await offlineWrite({
    kind: 'update',
    table: 'transactions',
    rowId: tx.id,
    patch: { status: 'pendiente', paid_at: null },
  });
}

export async function discardTx(tx: TransactionRow): Promise<void> {
  await offlineWrite({
    kind: 'update',
    table: 'transactions',
    rowId: tx.id,
    patch: { status: 'descartado' },
  });
}

/** Solo para movimientos capturados a mano (los generados se descartan, no se borran). */
export async function deleteManualTx(tx: TransactionRow): Promise<void> {
  if (tx.dedupe_key) {
    await discardTx(tx);
    return;
  }
  await offlineWrite({ kind: 'delete', table: 'transactions', rowId: tx.id });
}

export async function updateTx(
  id: string,
  patch: { amount?: Cents; note?: string | null; category_id?: string | null; date?: string },
  /** Solo de ESTE movimiento (p. ej. el banco cobró otro tipo de cambio); nunca del historial */
  fx?: TxFx | null,
): Promise<void> {
  if (patch.amount !== undefined) assertCents(patch.amount);
  await offlineWrite({
    kind: 'update',
    table: 'transactions',
    rowId: id,
    patch: { ...patch, ...fxColumns(fx) },
  });
}

/**
 * Saldo editado: se guarda como transacción "ajuste" (+ o −) con nota.
 * Nunca se sobrescribe un número.
 */
export async function addAdjustment(args: {
  userId: string;
  periodId: string;
  amount: Cents;
  note: string;
}): Promise<void> {
  if (args.amount === 0) return;
  const row = newTxRow({
    user_id: args.userId,
    period_id: args.periodId,
    type: 'ajuste',
    amount: assertCents(args.amount),
    date: todayIn(),
    note: args.note.trim().slice(0, 200) || 'Saldo editado',
  });
  await offlineWrite({ kind: 'insert', table: 'transactions', row });
}

/** Movimiento capturado en otra moneda (Pro): `amount` ya viene convertido a pesos. */
export interface TxFx {
  currency: ForeignCurrency;
  originalAmount: Cents;
  rateMicro: number;
}

function fxColumns(fx: TxFx | null | undefined) {
  if (!fx) return {};
  return {
    currency: fx.currency,
    original_amount: assertCents(fx.originalAmount),
    fx_rate_micro: fx.rateMicro,
  };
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
  /** Pagado con tarjeta de crédito (Pro) */
  cardId?: string | null;
  /** Meses sin intereses (2 o más) */
  msiMonths?: number | null;
  /** Capturado en USD/EUR */
  fx?: TxFx | null;
}): Promise<TransactionRow> {
  const msi = args.cardId && args.msiMonths && args.msiMonths >= 2 ? args.msiMonths : null;
  const row = newTxRow({
    user_id: args.userId,
    period_id: args.periodId,
    type: 'gasto',
    amount: assertCents(args.amount),
    date: args.date ?? todayIn(),
    category_id: args.categoryId,
    template_id: args.templateId,
    note: args.note?.trim() ? args.note.trim().slice(0, 200) : null,
    ...(args.cardId ? { card_id: args.cardId, card_kind: 'compra', msi_months: msi } : {}),
    ...fxColumns(args.fx),
  });
  await offlineWrite({ kind: 'insert', table: 'transactions', row });
  return row;
}

/** Ingreso extra (bono, aguinaldo, PTU…) o ingreso real del variable. */
export async function addIncome(args: {
  userId: string;
  periodId: string;
  amount: Cents;
  tag: IncomeTag;
  note: string | null;
  /** Capturado en USD/EUR */
  fx?: TxFx | null;
}): Promise<void> {
  const row = newTxRow({
    user_id: args.userId,
    period_id: args.periodId,
    type: 'ingreso',
    amount: assertCents(args.amount),
    date: todayIn(),
    income_tag: args.tag,
    note: args.note?.trim() ? args.note.trim().slice(0, 200) : null,
    ...fxColumns(args.fx),
  });
  await offlineWrite({ kind: 'insert', table: 'transactions', row });
}
