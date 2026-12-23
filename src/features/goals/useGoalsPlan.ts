import { useMemo } from 'react';

import { periodConfigOf, toGoalMovement } from '@/features/data/mappers';
import { useGoalMovements, useGoals, useProfile } from '@/features/data/queries';
import {
  goalBalance,
  goalsPlanRemaining,
  perPeriodContribution,
  todayIn,
  totalOf,
  type AffordGoals,
} from '@/lib/finance';

/** Lo ahorrado en metas y lo que falta apartar este periodo (para "¿Me alcanza?"). */
export function useGoalsPlan(periodId: string | undefined): AffordGoals | undefined {
  const goals = useGoals();
  const movements = useGoalMovements();
  const profile = useProfile();
  return useMemo(() => {
    if (!goals.data || !movements.data || !profile.data || !periodId) return undefined;
    const config = periodConfigOf(profile.data);
    const today = todayIn(profile.data.timezone);
    const movs = movements.data.map(toGoalMovement);
    const active = goals.data.filter((g) => !g.is_archived);
    const rows = active.map((g) => {
      const balance = goalBalance(movs, g.id);
      const contributed = totalOf(movs.filter((m) => m.goalId === g.id && m.periodId === periodId));
      return {
        balance,
        contributedThisPeriod: contributed,
        perPeriod: g.target_date
          ? perPeriodContribution(
              config,
              balance - contributed,
              g.target_amount,
              g.target_date,
              today,
            )
          : null,
      };
    });
    return {
      planRemaining: goalsPlanRemaining(rows),
      saved: rows.reduce((acc, r) => acc + Math.max(0, r.balance), 0),
    };
  }, [goals.data, movements.data, profile.data, periodId]);
}
