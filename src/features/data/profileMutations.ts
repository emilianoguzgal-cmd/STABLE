import { getPeriodForDate, todayIn, type PeriodConfig } from '@/lib/finance';
import { assertCents, type Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import { periodConfigOf, type Profile } from './mappers';
import { syncPeriods } from './sync';

/**
 * Cambia ingreso y/o periodo.
 * - El periodo actual guardado se ajusta a las nuevas fechas (sus movimientos se quedan).
 * - El ingreso fijo automático del periodo actual se vuelve a generar con el nuevo monto.
 */
export async function updateIncomeAndPeriod(args: {
  profile: Profile;
  incomeType: 'fijo' | 'variable';
  incomeAmount: Cents;
  period: PeriodConfig;
}): Promise<Profile> {
  const { profile } = args;
  const today = todayIn(profile.timezone);
  const oldRange = getPeriodForDate(periodConfigOf(profile), today);

  const updated = must(
    await supabase
      .from('profiles')
      .update({
        income_type: args.incomeType,
        income_amount: assertCents(args.incomeAmount),
        period_type: args.period.type,
        period_start_day1:
          args.period.type === 'mensual' ? args.period.startDay : args.period.startDay1,
        period_start_day2: args.period.type === 'quincenal' ? args.period.startDay2 : 16,
      })
      .eq('user_id', profile.user_id)
      .select('*')
      .single(),
  );

  const newRange = getPeriodForDate(args.period, today);
  const current = must(
    await supabase.from('periods').select('*').eq('start_date', oldRange.start).limit(1),
  )[0];

  if (current) {
    if (current.start_date !== newRange.start || current.end_date !== newRange.end) {
      // Si ya existe un periodo con el nuevo inicio, se respeta; si no, se ajusta el actual
      const clash = must(
        await supabase.from('periods').select('id').eq('start_date', newRange.start).limit(1),
      )[0];
      if (!clash) {
        ok(
          await supabase
            .from('periods')
            .update({ start_date: newRange.start, end_date: newRange.end })
            .eq('id', current.id),
        );
      }
    }
    // Ingreso fijo automático del periodo actual: se regenera con el monto nuevo
    ok(
      await supabase
        .from('transactions')
        .delete()
        .eq('period_id', current.id)
        .eq('dedupe_key', `income:${current.id}`),
    );
  }

  await syncPeriods(updated);
  return updated;
}
