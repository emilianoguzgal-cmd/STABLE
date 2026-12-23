import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { periodConfigOf, type PeriodRow, type Profile } from '@/features/data/mappers';
import { annualPlan, type AnnualPlan } from '@/lib/finance';
import { sumCents, type Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import type { AnnualRow, SetAsideRow } from './service';

export * from './service';

export const annualKeys = {
  expenses: ['annual', 'expenses'] as const,
  setAsides: ['annual', 'setAsides'] as const,
  all: ['annual'] as const,
};

export function useAnnualExpenses() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: annualKeys.expenses,
    enabled: !!userId,
    queryFn: async (): Promise<AnnualRow[]> =>
      must(await supabase.from('annual_expenses').select('*').order('due_date')),
  });
}

export function useAnnualSetAsides() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: annualKeys.setAsides,
    enabled: !!userId,
    queryFn: async (): Promise<SetAsideRow[]> =>
      must(await supabase.from('annual_set_asides').select('*').limit(5000)),
  });
}

export interface AnnualItem {
  row: AnnualRow;
  plan: AnnualPlan;
}

export interface AnnualState {
  loading: boolean;
  error: boolean;
  items: AnnualItem[];
  /** Lo que falta apartar este periodo (todas) */
  due: Cents;
  /** Apartado neto en este periodo (sale de "en tu cuenta") */
  netThisPeriod: Cents;
}

export function useAnnualState(
  profile: Profile | undefined,
  period: PeriodRow | undefined,
  today: string,
): AnnualState {
  const expenses = useAnnualExpenses();
  const setAsides = useAnnualSetAsides();
  return useMemo(() => {
    const rows = setAsides.data ?? [];
    const netThisPeriod = period
      ? sumCents(rows.filter((r) => r.period_id === period.id).map((r) => r.amount))
      : 0;
    const base = {
      loading: expenses.isLoading || setAsides.isLoading,
      error: expenses.isError || setAsides.isError,
      netThisPeriod,
    };
    if (!profile || !period || !expenses.data) return { ...base, items: [], due: 0 };
    const config = periodConfigOf(profile);
    const items = expenses.data
      .filter((e) => e.is_active)
      .map((row) => {
        const own = rows.filter((r) => r.annual_expense_id === row.id);
        const savedThisPeriod = sumCents(
          own.filter((r) => r.period_id === period.id).map((r) => r.amount),
        );
        const savedBefore = sumCents(own.map((r) => r.amount)) - savedThisPeriod;
        return {
          row,
          plan: annualPlan({
            config,
            today,
            period: { start: period.start_date, end: period.end_date },
            amount: row.amount,
            dueDate: row.due_date,
            savedBefore,
            savedThisPeriod,
          }),
        };
      });
    return { ...base, items, due: sumCents(items.map((i) => i.plan.due)) };
  }, [
    expenses.data,
    expenses.isLoading,
    expenses.isError,
    setAsides.data,
    setAsides.isLoading,
    setAsides.isError,
    profile,
    period,
    today,
  ]);
}
