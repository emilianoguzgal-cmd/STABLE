import {
  autopayToMark,
  billHistoryOf,
  generatePeriodItems,
  getPeriodForDate,
  periodsToCreate,
  todayIn,
  type PeriodRange,
} from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import { periodConfigOf, toFinanceTemplate, toFinanceTx, type Profile } from './mappers';

/**
 * Asegura que exista el periodo actual (y los que falten desde el último),
 * con su ingreso fijo y un pendiente por cada vencimiento. Marca domiciliados.
 *
 * IDEMPOTENTE: periodos con unique(user_id, start_date) y transacciones con
 * unique(user_id, dedupe_key) + ignoreDuplicates. Correrlo 10 veces no duplica nada.
 */
export async function syncPeriods(profile: Profile, now: Date = new Date()): Promise<void> {
  const userId = profile.user_id;
  const today = todayIn(profile.timezone, now);
  const config = periodConfigOf(profile);
  const current = getPeriodForDate(config, today);

  const last = must(
    await supabase
      .from('periods')
      .select('start_date')
      .order('start_date', { ascending: false })
      .limit(1),
  );
  const lastStart = last[0]?.start_date ?? null;
  const isFirst = lastStart === null;
  const toCreate = periodsToCreate(config, lastStart, today);

  if (toCreate.length > 0) {
    ok(
      await supabase.from('periods').upsert(
        toCreate.map((p) => ({
          user_id: userId,
          start_date: p.start,
          end_date: p.end,
          // El primer periodo de la cuenta no tiene nada que cerrar
          close_reviewed: isFirst,
        })),
        { onConflict: 'user_id,start_date', ignoreDuplicates: true },
      ),
    );
  }

  const targets: PeriodRange[] = [...toCreate];
  if (!targets.some((t) => t.start === current.start)) targets.push(current);

  const periodRows = must(
    await supabase
      .from('periods')
      .select('id,start_date,end_date')
      .in(
        'start_date',
        targets.map((t) => t.start),
      ),
  );

  const templates = must(
    await supabase
      .from('expense_templates')
      .select('*')
      .in('kind', ['fijo', 'recibo'])
      .eq('is_active', true),
  ).map(toFinanceTemplate);

  // Recibos variables: el pendiente se crea con el monto estimado a partir de los ya pagados
  const billIds = templates.filter((t) => t.kind === 'recibo').map((t) => t.id);
  const billTxs =
    billIds.length > 0
      ? must(
          await supabase
            .from('transactions')
            .select('*')
            .in('template_id', billIds)
            .eq('status', 'pagado'),
        ).map(toFinanceTx)
      : [];
  const billHistory = Object.fromEntries(billIds.map((id) => [id, billHistoryOf(id, billTxs)]));

  const rows = periodRows.flatMap((p) =>
    generatePeriodItems({
      period: { start: p.start_date, end: p.end_date },
      periodId: p.id,
      templates,
      incomeType: profile.income_type,
      incomeAmount: profile.income_amount,
      billHistory,
    }).map((item) => ({
      user_id: userId,
      period_id: p.id,
      type: item.type,
      amount: item.amount,
      status: item.status,
      date: item.date,
      paid_at: item.status === 'pagado' ? new Date(`${item.date}T12:00:00Z`).toISOString() : null,
      income_tag: item.incomeTag,
      template_id: item.templateId,
      category_id: item.categoryId,
      dedupe_key: item.dedupeKey,
    })),
  );

  if (rows.length > 0) {
    ok(
      await supabase
        .from('transactions')
        .upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true }),
    );
  }

  await markAutopay(today);
}

/** Domiciliados: se marcan pagados solos en su fecha. */
export async function markAutopay(today: string): Promise<number> {
  const pending = must(
    await supabase
      .from('transactions')
      .select('*')
      .eq('status', 'pendiente')
      .eq('type', 'gasto')
      .lte('date', today)
      .not('template_id', 'is', null),
  );
  if (pending.length === 0) return 0;
  const autopayTemplates = must(
    await supabase.from('expense_templates').select('*').eq('is_autopay', true),
  ).map(toFinanceTemplate);
  const ids = autopayToMark(pending.map(toFinanceTx), autopayTemplates, today);
  for (const id of ids) {
    const tx = pending.find((p) => p.id === id);
    if (!tx) continue;
    ok(
      await supabase
        .from('transactions')
        .update({ status: 'pagado', paid_at: new Date(`${tx.date}T12:00:00Z`).toISOString() })
        .eq('id', id)
        .eq('status', 'pendiente'),
    );
  }
  return ids.length;
}
