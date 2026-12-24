import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { withPending, withPendingOne } from '@/features/offline/runtime';
import { addDays, getPeriodForDate, todayIn } from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';

import {
  periodConfigOf,
  type Category,
  type GoalMovementRow,
  type GoalRow,
  type GroupRow,
  type PeriodRow,
  type Profile,
  type TemplateRow,
  type TransactionRow,
} from './mappers';

export const qk = {
  profile: ['profile'] as const,
  categories: ['categories'] as const,
  templates: ['templates'] as const,
  groups: ['groups'] as const,
  periods: ['periods'] as const,
  periodTx: (periodId: string) => ['transactions', 'period', periodId] as const,
  recentTx: ['transactions', 'recent'] as const,
  goals: ['goals'] as const,
  goalMovements: ['goalMovements'] as const,
};

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  if (res.data === null) throw new Error('Sin datos');
  return res.data;
}

export function useProfile() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.profile,
    enabled: !!userId,
    queryFn: async (): Promise<Profile> =>
      unwrap(
        await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', userId ?? '')
          .single(),
      ),
  });
}

export function useCategories() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.categories,
    enabled: !!userId,
    queryFn: async (): Promise<Category[]> =>
      unwrap(await supabase.from('categories').select('*').order('sort_order').order('name')),
  });
}

export function useTemplates() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.templates,
    enabled: !!userId,
    queryFn: async (): Promise<TemplateRow[]> =>
      unwrap(await supabase.from('expense_templates').select('*').order('name')),
  });
}

export function useGroups() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.groups,
    enabled: !!userId,
    queryFn: async (): Promise<GroupRow[]> =>
      unwrap(await supabase.from('expense_groups').select('*').order('name')),
  });
}

export function usePeriods() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.periods,
    enabled: !!userId,
    queryFn: async (): Promise<PeriodRow[]> =>
      unwrap(await supabase.from('periods').select('*').order('start_date', { ascending: false })),
  });
}

export async function fetchPeriodTransactions(periodId: string): Promise<TransactionRow[]> {
  const rows = unwrap(
    await supabase
      .from('transactions')
      .select('*')
      .eq('period_id', periodId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
  );
  // + lo hecho sin internet que aún no sube
  return withPending('transactions', rows, (r) => r.period_id === periodId);
}

export function usePeriodTransactions(periodId: string | undefined) {
  return useQuery({
    queryKey: qk.periodTx(periodId ?? 'none'),
    enabled: !!periodId,
    queryFn: () => fetchPeriodTransactions(periodId ?? ''),
  });
}

/** Movimientos de los últimos 400 días (suscripciones, revisión semanal, atajos). */
export function useRecentTransactions() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.recentTx,
    enabled: !!userId,
    queryFn: async (): Promise<TransactionRow[]> =>
      withPending(
        'transactions',
        unwrap(
          await supabase
            .from('transactions')
            .select('*')
            .gte('date', addDays(todayIn(), -400))
            .order('date', { ascending: false })
            .limit(2000),
        ),
      ),
  });
}

/**
 * Un movimiento. Sin internet usa lo que ya está guardado en otras listas
 * (incluido lo registrado sin conexión).
 */
export function useTransaction(id: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['transactions', 'one', id],
    queryFn: async (): Promise<TransactionRow | null> => {
      const res = await supabase.from('transactions').select('*').eq('id', id).maybeSingle();
      if (res.error) throw new Error(res.error.message);
      return withPendingOne('transactions', res.data, id);
    },
    initialData: () => {
      for (const [, data] of qc.getQueriesData<TransactionRow[]>({ queryKey: ['transactions'] })) {
        const found = Array.isArray(data) ? data.find((t) => t.id === id) : undefined;
        if (found) return found;
      }
      return undefined;
    },
    initialDataUpdatedAt: 0,
  });
}

export function useGoals() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.goals,
    enabled: !!userId,
    queryFn: async (): Promise<GoalRow[]> =>
      unwrap(await supabase.from('goals').select('*').order('created_at')),
  });
}

export function useGoalMovements() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.goalMovements,
    enabled: !!userId,
    queryFn: async (): Promise<GoalMovementRow[]> =>
      withPending(
        'goal_movements',
        unwrap(
          await supabase
            .from('goal_movements')
            .select('*')
            .order('created_at', { ascending: false }),
        ),
      ),
  });
}

/** Periodo actual según el perfil y la fecha de hoy (America/Monterrey). */
export function useCurrentPeriodRow() {
  const profile = useProfile();
  const periods = usePeriods();
  return useMemo(() => {
    if (!profile.data || !periods.data) return { period: undefined, loading: true };
    const range = getPeriodForDate(periodConfigOf(profile.data), todayIn(profile.data.timezone));
    const period = periods.data.find((p) => p.start_date === range.start);
    return { period, loading: false };
  }, [profile.data, periods.data]);
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries(), [qc]);
}
