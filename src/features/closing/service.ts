import { computeCarryover, getPeriodForDate, todayIn } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import { loadPeriodSummary } from '../data/loadSummary';
import { periodConfigOf, type PeriodRow, type Profile, type TransactionRow } from '../data/mappers';

export interface ClosingState {
  current: PeriodRow;
  oldPeriods: PeriodRow[];
  pending: TransactionRow[];
  carryover: Cents;
  closedBefore: number;
}

/** Periodos anteriores sin cerrar → hay que mostrar el cierre. */
export function needsClosing(periods: readonly PeriodRow[], currentStart: string): boolean {
  return periods.some((p) => p.status === 'abierto' && p.start_date < currentStart);
}

export async function loadClosingState(
  profile: Profile,
  now: Date = new Date(),
): Promise<ClosingState | null> {
  const range = getPeriodForDate(periodConfigOf(profile), todayIn(profile.timezone, now));
  const periods = must(
    await supabase.from('periods').select('*').order('start_date', { ascending: true }),
  );
  const current = periods.find((p) => p.start_date === range.start);
  if (!current) return null;
  const oldPeriods = periods.filter((p) => p.status === 'abierto' && p.start_date < range.start);
  if (oldPeriods.length === 0) return null;
  const pending = must(
    await supabase
      .from('transactions')
      .select('*')
      .in(
        'period_id',
        oldPeriods.map((p) => p.id),
      )
      .eq('status', 'pendiente')
      .order('date'),
  );
  // Para el sobrante con ingreso variable se usa solo lo que realmente entró
  const summaries = await Promise.all(
    oldPeriods.map((p) =>
      loadPeriodSummary(profile, p, {
        ignoreEstimate: profile.income_type === 'variable',
        today: p.end_date,
      }),
    ),
  );
  return {
    current,
    oldPeriods,
    pending,
    carryover: computeCarryover(summaries.map((s) => s.tengo)),
    closedBefore: periods.filter((p) => p.status === 'cerrado').length,
  };
}

/** "Pasar al siguiente": el pendiente se mueve al periodo actual (sigue contando como comprometido). */
export async function passToNext(args: {
  userId: string;
  tx: TransactionRow;
  current: PeriodRow;
  surcharge: Cents;
  surchargeCategoryId: string | null;
  label: string;
}): Promise<void> {
  ok(
    await supabase
      .from('transactions')
      .update({ period_id: args.current.id })
      .eq('id', args.tx.id)
      .eq('status', 'pendiente'),
  );
  if (args.surcharge > 0) {
    ok(
      await supabase.from('transactions').upsert(
        {
          user_id: args.userId,
          period_id: args.current.id,
          type: 'gasto',
          amount: args.surcharge,
          status: 'pendiente',
          date: todayIn(),
          category_id: args.surchargeCategoryId,
          note: `Recargo: ${args.label}`.slice(0, 200),
          // Un recargo por pendiente: idempotente si se toca dos veces
          dedupe_key: `recargo:${args.tx.id}`,
        },
        { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
      ),
    );
  }
}

export async function discardPending(txId: string): Promise<void> {
  ok(
    await supabase
      .from('transactions')
      .update({ status: 'descartado' })
      .eq('id', txId)
      .eq('status', 'pendiente'),
  );
}

export type CarryoverChoice = 'sumar' | 'meta' | 'nada';

/**
 * Termina el cierre. Idempotente: primero cierra los periodos viejos que sigan abiertos;
 * si ninguno estaba abierto (otro intento ya cerró), no vuelve a aplicar el sobrante.
 */
export async function finishClosing(args: {
  userId: string;
  state: ClosingState;
  choice: CarryoverChoice;
  goalId: string | null;
}): Promise<{ applied: boolean }> {
  const closed = must(
    await supabase
      .from('periods')
      .update({ status: 'cerrado', closed_at: new Date().toISOString(), close_reviewed: true })
      .in(
        'id',
        args.state.oldPeriods.map((p) => p.id),
      )
      .eq('status', 'abierto')
      .select('id'),
  );
  if (closed.length === 0) return { applied: false };

  const amount = args.state.carryover;
  if (amount > 0 && args.choice !== 'nada') {
    ok(
      await supabase
        .from('periods')
        .update({ carryover_amount: args.state.current.carryover_amount + amount })
        .eq('id', args.state.current.id),
    );
    if (args.choice === 'meta' && args.goalId) {
      ok(
        await supabase.from('goal_movements').insert({
          user_id: args.userId,
          goal_id: args.goalId,
          period_id: args.state.current.id,
          amount,
          note: 'Sobrante del periodo anterior',
        }),
      );
    }
  }
  ok(
    await supabase.from('periods').update({ close_reviewed: true }).eq('id', args.state.current.id),
  );
  return { applied: true };
}
