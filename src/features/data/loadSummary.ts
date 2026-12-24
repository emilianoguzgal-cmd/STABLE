import { computePeriodSummary, getPeriodForDate, todayIn, type PeriodSummary } from '@/lib/finance';
import { sumCents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { loadLoansNet } from '../loans/data';
import { loadSharedNet } from '../shared/data';

import { periodConfigOf, type PeriodRow, type Profile } from './mappers';
import { buildSummaryInput } from './summaryInput';

/** Carga datos de un periodo y calcula su resumen (fuera de React). */
export async function loadPeriodSummary(
  profile: Profile,
  period: PeriodRow,
  opts: { ignoreEstimate?: boolean; today?: string } = {},
): Promise<PeriodSummary> {
  const range = { start: period.start_date, end: period.end_date };
  const [transactions, templates, movements, annualNet, loansNet, sharedNet] = await Promise.all([
    supabase.from('transactions').select('*').eq('period_id', period.id).then(must),
    supabase.from('expense_templates').select('*').then(must),
    supabase.from('goal_movements').select('*').eq('period_id', period.id).then(must),
    // Lo apartado para gastos anuales no es sobrante. Si la tabla aún no existe, no hay apartados.
    supabase
      .from('annual_set_asides')
      .select('amount')
      .eq('period_id', period.id)
      .then((r) => (r.error || !r.data ? 0 : sumCents(r.data.map((x) => x.amount)))),
    // Préstamos: lo prestado no es sobrante; lo que te prestaron sí está en la cuenta.
    // Lo que debes no se resta aquí: cuenta en "Por pagar" del periodo donde vence.
    loadLoansNet(period.id),
    // Grupos: lo que pagaste por otros no es sobrante; lo que te liquidaron sí
    loadSharedNet(profile.user_id, range),
  ]);
  return computePeriodSummary(
    buildSummaryInput({
      profile,
      period,
      transactions,
      templates,
      movements,
      today: opts.today,
      ignoreEstimate: opts.ignoreEstimate,
      annualNet,
      loansNet,
      sharedNet,
    }),
  );
}

export async function loadCurrentSummary(
  profile: Profile,
): Promise<{ period: PeriodRow; summary: PeriodSummary } | null> {
  const range = getPeriodForDate(periodConfigOf(profile), todayIn(profile.timezone));
  const rows = must(
    await supabase.from('periods').select('*').eq('start_date', range.start).limit(1),
  );
  const period = rows[0];
  if (!period) return null;
  return { period, summary: await loadPeriodSummary(profile, period) };
}
