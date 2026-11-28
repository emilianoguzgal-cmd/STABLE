import { assertCents, type Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { ok } from '@/lib/supabase/result';

export async function createGoal(args: {
  userId: string;
  name: string;
  target: Cents;
  targetDate: string | null;
}): Promise<void> {
  ok(
    await supabase.from('goals').insert({
      user_id: args.userId,
      name: args.name.trim(),
      target_amount: assertCents(args.target),
      target_date: args.targetDate,
    }),
  );
}

export async function updateGoal(
  id: string,
  patch: {
    name?: string;
    target_amount?: Cents;
    target_date?: string | null;
    is_archived?: boolean;
  },
): Promise<void> {
  ok(await supabase.from('goals').update(patch).eq('id', id));
}

export async function deleteGoal(id: string): Promise<void> {
  ok(await supabase.from('goals').delete().eq('id', id));
}

/** Apartar (+) o retirar (−). La base impide retirar más de lo acumulado. */
export async function addGoalMovement(args: {
  userId: string;
  goalId: string;
  periodId: string;
  amount: Cents;
  note?: string | null;
}): Promise<void> {
  if (args.amount === 0) return;
  ok(
    await supabase.from('goal_movements').insert({
      user_id: args.userId,
      goal_id: args.goalId,
      period_id: args.periodId,
      amount: assertCents(args.amount),
      note: args.note ?? null,
    }),
  );
}
