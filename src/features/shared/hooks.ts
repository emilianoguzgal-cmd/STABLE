import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { withPending } from '@/features/offline/runtime';
import {
  groupBalances,
  myPosition,
  simplifyDebts,
  type Debt,
  type SharedExpense,
  type SharedSettlement,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { canAddGroup } from '@/lib/planConfig';
import { usePlan } from '@/lib/plan';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import {
  fetchGroups,
  sharedKeys,
  toSharedExpense,
  toSharedSettlement,
  type SharedExpenseRow,
  type SharedGroupRow,
  type SharedMemberRow,
  type SharedSettlementRow,
} from './data';

export function useSharedGroupsQuery() {
  const { userId } = useAuth();
  return useQuery({ queryKey: sharedKeys.groups, enabled: !!userId, queryFn: fetchGroups });
}

function useSharedExpensesQuery() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: sharedKeys.expenses,
    enabled: !!userId,
    queryFn: async (): Promise<SharedExpenseRow[]> =>
      withPending(
        'shared_expenses',
        must(
          await supabase
            .from('shared_expenses')
            .select('*')
            .order('date', { ascending: false })
            .order('created_at', { ascending: false }),
        ),
      ),
  });
}

function useSharedSettlementsQuery() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: sharedKeys.settlements,
    enabled: !!userId,
    queryFn: async (): Promise<SharedSettlementRow[]> =>
      withPending(
        'shared_settlements',
        must(
          await supabase
            .from('shared_settlements')
            .select('*')
            .order('date', { ascending: false })
            .order('created_at', { ascending: false }),
        ),
      ),
  });
}

export interface GroupView {
  group: SharedGroupRow;
  members: SharedMemberRow[];
  expenses: SharedExpense[];
  settlements: SharedSettlement[];
  balances: Map<string, Cents>;
  debts: Debt[];
  mine: { teDeben: Cents; debes: Cents };
}

export interface SharedState {
  loading: boolean;
  groups: GroupView[];
  expenses: SharedExpense[];
  settlements: SharedSettlement[];
  activeCount: number;
  canAdd: boolean;
  teDeben: Cents;
  debes: Cents;
  nameOf: (userId: string) => string;
}

/** Tus grupos con saldos (desde la caché si no hay internet). */
export function useShared(): SharedState {
  const { userId } = useAuth();
  const plan = usePlan();
  const g = useSharedGroupsQuery();
  const e = useSharedExpensesQuery();
  const s = useSharedSettlementsQuery();
  return useMemo(() => {
    const groups = g.data?.groups ?? [];
    const members = g.data?.members ?? [];
    const expenses = (e.data ?? []).map(toSharedExpense);
    const settlements = (s.data ?? []).map(toSharedSettlement);
    const me = userId ?? '';
    const views: GroupView[] = groups.map((group) => {
      const ex = expenses.filter((x) => x.groupId === group.id);
      const st = settlements.filter((x) => x.groupId === group.id);
      const balances = groupBalances(ex, st);
      return {
        group,
        members: members.filter((m) => m.group_id === group.id),
        expenses: ex,
        settlements: st,
        balances,
        debts: simplifyDebts(balances),
        mine: myPosition(balances, me),
      };
    });
    const names = new Map(members.map((m) => [m.user_id, m.display_name]));
    const activeCount = groups.filter((x) => !x.is_archived).length;
    // Sin las tablas (o sin datos aún) no hay grupos: no bloquea el resumen
    const pending = (q: { isLoading: boolean; isError: boolean }) => q.isLoading && !q.isError;
    return {
      loading: pending(g) || pending(e) || pending(s),
      groups: views,
      expenses,
      settlements,
      activeCount,
      canAdd: canAddGroup(plan, activeCount),
      teDeben: views.reduce((a, v) => a + v.mine.teDeben, 0),
      debes: views.reduce((a, v) => a + v.mine.debes, 0),
      nameOf: (id: string) => (id === me ? 'Tú' : (names.get(id) ?? 'Alguien')),
    };
  }, [g, e, s, userId, plan]);
}

/**
 * Tiempo real: cuando alguien del grupo agrega, liquida o entra, se actualiza la pantalla.
 * Solo se conecta si tienes grupos.
 */
export function useSharedRealtime() {
  const qc = useQueryClient();
  const { userId } = useAuth();
  const groups = useSharedGroupsQuery();
  const hasGroups = (groups.data?.groups.length ?? 0) > 0;
  useEffect(() => {
    if (!userId || !hasGroups) return;
    const refresh = () => qc.invalidateQueries({ queryKey: sharedKeys.all });
    const channel = supabase
      .channel(`compartidos-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_expenses' }, refresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_settlements' },
        refresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_members' }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel).catch(() => undefined);
    };
  }, [qc, userId, hasGroups]);
}
