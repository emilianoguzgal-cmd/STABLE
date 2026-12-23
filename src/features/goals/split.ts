import type { SplitAmounts } from '@/lib/finance';
import { assertCents, type Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { addGoalMovement } from './mutations';

export const SPLIT_GOAL_NAMES = {
  deudas: 'Para tarjetas y deudas',
  colchon: 'Colchón',
  metas: 'Mis metas',
} as const;

/** Busca una meta activa por nombre (sin distinguir mayúsculas) o la crea. */
export async function ensureGoal(userId: string, name: string, target: Cents): Promise<string> {
  const existing = must(
    await supabase.from('goals').select('id, name').eq('is_archived', false),
  ).find((g) => g.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (existing) return existing.id;
  const row = must(
    await supabase
      .from('goals')
      .insert({ user_id: userId, name, target_amount: assertCents(Math.max(1, target)) })
      .select('id')
      .single(),
  );
  return row.id;
}

/**
 * Reparto de aguinaldo/PTU con un toque: aparta cada parte en una meta
 * (deudas → "Para tarjetas y deudas", colchón → "Colchón", metas → la meta elegida).
 * "Gusto" no se aparta: se queda en el Saldo libre.
 */
export async function applySplit(args: {
  userId: string;
  periodId: string;
  amounts: SplitAmounts;
  /** Meta para la parte de "metas"; si no hay, se crea "Mis metas" */
  goalId: string | null;
}): Promise<void> {
  const { userId, periodId, amounts } = args;
  const parts: { amount: Cents; goal: () => Promise<string> }[] = [
    {
      amount: amounts.deudas,
      goal: () => ensureGoal(userId, SPLIT_GOAL_NAMES.deudas, amounts.deudas),
    },
    {
      amount: amounts.colchon,
      goal: () => ensureGoal(userId, SPLIT_GOAL_NAMES.colchon, amounts.colchon),
    },
    {
      amount: amounts.metas,
      goal: async () => args.goalId ?? ensureGoal(userId, SPLIT_GOAL_NAMES.metas, amounts.metas),
    },
  ];
  for (const p of parts) {
    if (p.amount <= 0) continue;
    const goalId = await p.goal();
    await addGoalMovement({ userId, goalId, periodId, amount: p.amount, note: 'Reparto' });
  }
}
