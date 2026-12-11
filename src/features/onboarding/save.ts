import { firstAnchor, isScheduledKind, todayIn, type PeriodConfig } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import type { Profile } from '../data/mappers';
import { syncPeriods } from '../data/sync';
import type { PresetExpense } from './presets';

export interface OnboardingData {
  incomeType: 'fijo' | 'variable';
  incomeAmount: Cents;
  period: PeriodConfig;
  expenses: PresetExpense[];
  goal: { name: string; target: Cents; targetDate: string | null } | null;
}

/**
 * Guarda el onboarding. Es idempotente: como el usuario aún no tiene datos reales,
 * primero limpia lo que haya quedado de un intento anterior y luego inserta.
 */
export async function saveOnboarding(userId: string, data: OnboardingData): Promise<Profile> {
  // Limpieza de intentos previos (solo antes de terminar el onboarding)
  ok(await supabase.from('goal_movements').delete().eq('user_id', userId));
  ok(await supabase.from('transactions').delete().eq('user_id', userId));
  ok(await supabase.from('goals').delete().eq('user_id', userId));
  ok(await supabase.from('expense_templates').delete().eq('user_id', userId));
  ok(await supabase.from('periods').delete().eq('user_id', userId));

  const profile = must(
    await supabase
      .from('profiles')
      .update({
        income_type: data.incomeType,
        income_amount: data.incomeAmount,
        period_type: data.period.type,
        period_start_day1:
          data.period.type === 'mensual' ? data.period.startDay : data.period.startDay1,
        period_start_day2: data.period.type === 'quincenal' ? data.period.startDay2 : 16,
      })
      .eq('user_id', userId)
      .select('*')
      .single(),
  );

  const categories = must(await supabase.from('categories').select('id,slug'));
  const catId = (slug: string) => categories.find((c) => c.slug === slug)?.id ?? null;
  const today = todayIn(profile.timezone);

  const selected = data.expenses.filter((e) => e.selected && e.amount > 0);
  if (selected.length > 0) {
    ok(
      await supabase.from('expense_templates').insert(
        selected.map((e) => ({
          user_id: userId,
          kind: e.kind,
          name: e.name,
          amount: e.amount,
          category_id: catId(e.categorySlug),
          frequency: isScheduledKind(e.kind) ? e.frequency : null,
          due_day: isScheduledKind(e.kind) ? e.dueDay : null,
          anchor_date:
            isScheduledKind(e.kind) && e.frequency
              ? firstAnchor(e.frequency, e.dueDay, today)
              : null,
        })),
      ),
    );
  }

  if (data.goal) {
    ok(
      await supabase.from('goals').insert({
        user_id: userId,
        name: data.goal.name,
        target_amount: data.goal.target,
        target_date: data.goal.targetDate,
      }),
    );
  }

  await syncPeriods(profile);
  return profile;
}

export async function completeOnboarding(userId: string): Promise<void> {
  ok(await supabase.from('profiles').update({ onboarding_completed: true }).eq('user_id', userId));
}
