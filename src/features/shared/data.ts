/**
 * Finanzas compartidas: filas, cambios y cálculo para tu resumen. Sin React.
 * Crear y entrar a un grupo necesita internet; gastos y liquidaciones van a la cola.
 */
import * as Crypto from 'expo-crypto';

import type { TemplateRow } from '@/features/data/mappers';
import { nowIso, offlineWrite, registerCacheRule } from '@/features/offline/runtime';
import {
  myPosition,
  groupBalances,
  sharedForPeriod,
  type PeriodRange,
  type Share,
  type SharedExpense,
  type SharedSettlement,
  type SplitType,
} from '@/lib/finance';
import { assertCents, sumCents, type Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import type { Tables } from '@/lib/supabase/database.types';
import { must } from '@/lib/supabase/result';

export type SharedGroupRow = Tables<'shared_groups'>;
export type SharedMemberRow = Tables<'shared_members'>;
export type SharedExpenseRow = Tables<'shared_expenses'>;
export type SharedSettlementRow = Tables<'shared_settlements'>;

export const sharedKeys = {
  all: ['shared'] as const,
  groups: ['shared', 'groups'] as const,
  expenses: ['shared', 'expenses'] as const,
  settlements: ['shared', 'settlements'] as const,
};

registerCacheRule('shared_expenses', sharedKeys.expenses, () => ({ list: () => true }));
registerCacheRule('shared_settlements', sharedKeys.settlements, () => ({ list: () => true }));

export function toSharedExpense(r: SharedExpenseRow): SharedExpense {
  const raw = Array.isArray(r.shares) ? r.shares : [];
  const shares: Share[] = raw.flatMap((s) => {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return [];
    const userId = typeof s.user_id === 'string' ? s.user_id : null;
    const amount = typeof s.amount === 'number' ? s.amount : null;
    return userId && amount !== null ? [{ userId, amount }] : [];
  });
  return {
    id: r.id,
    groupId: r.group_id,
    paidBy: r.paid_by,
    amount: r.amount,
    description: r.description,
    categorySlug: r.category_slug,
    date: r.date,
    splitType: r.split_type as SplitType,
    shares,
  };
}

export const toSharedSettlement = (r: SharedSettlementRow): SharedSettlement => ({
  id: r.id,
  groupId: r.group_id,
  fromUser: r.from_user,
  toUser: r.to_user,
  amount: r.amount,
  date: r.date,
});

export interface GroupsData {
  groups: SharedGroupRow[];
  members: SharedMemberRow[];
}

export async function fetchGroups(): Promise<GroupsData> {
  const [groups, members] = await Promise.all([
    supabase.from('shared_groups').select('*').order('created_at'),
    supabase.from('shared_members').select('*').order('joined_at'),
  ]);
  return { groups: must(groups), members: must(members) };
}

// ——— En tu resumen ———

/** Tu parte cruzada con tus presupuestos (por la categoría con el mismo slug). */
export function sharedForSummary(args: {
  expenses: readonly SharedExpense[];
  settlements: readonly SharedSettlement[];
  me: string;
  range: PeriodRange;
  categories: readonly { id: string; slug: string | null }[];
  templates: readonly TemplateRow[];
}): {
  sharedNet: Cents;
  sharedDue: Cents;
  sharedSpend: { templateId: string | null; amount: Cents }[];
} {
  const p = sharedForPeriod(args.expenses, args.settlements, args.me, args.range);
  const templateFor = (slug: string | null) => {
    const cat = slug ? args.categories.find((c) => c.slug === slug) : undefined;
    if (!cat) return null;
    return (
      args.templates.find((t) => t.kind === 'variable' && t.is_active && t.category_id === cat.id)
        ?.id ?? null
    );
  };
  // Lo que debes se calcula por grupo (un grupo no compensa a otro)
  const byGroup = new Map<string, { e: SharedExpense[]; s: SharedSettlement[] }>();
  for (const e of args.expenses) {
    const g = byGroup.get(e.groupId) ?? { e: [], s: [] };
    g.e.push(e);
    byGroup.set(e.groupId, g);
  }
  for (const s of args.settlements) {
    const g = byGroup.get(s.groupId) ?? { e: [], s: [] };
    g.s.push(s);
    byGroup.set(s.groupId, g);
  }
  const sharedDue = sumCents(
    [...byGroup.values()].map((g) => myPosition(groupBalances(g.e, g.s), args.me).debes),
  );
  return {
    sharedNet: p.net,
    sharedDue,
    sharedSpend: p.myShares.map((s) => ({
      templateId: templateFor(s.categorySlug),
      amount: s.amount,
    })),
  };
}

/** Para el cierre (fuera de React): cuánto movieron tus grupos la cuenta en ese periodo. */
export async function loadSharedNet(me: string, range: PeriodRange): Promise<Cents> {
  const [e, s] = await Promise.all([
    supabase.from('shared_expenses').select('*').gte('date', range.start).lte('date', range.end),
    supabase.from('shared_settlements').select('*').gte('date', range.start).lte('date', range.end),
  ]);
  if (e.error || s.error || !e.data || !s.data) return 0;
  return sharedForPeriod(e.data.map(toSharedExpense), s.data.map(toSharedSettlement), me, range)
    .net;
}

// ——— Grupos (necesitan internet) ———

export async function createGroup(name: string, displayName: string): Promise<SharedGroupRow> {
  const { data, error } = await supabase.rpc('create_shared_group', {
    p_name: name.trim(),
    p_display_name: displayName,
  });
  if (error || !data) throw new Error(error?.message ?? 'Sin datos');
  return data as SharedGroupRow;
}

export async function joinGroup(code: string, displayName: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_shared_group', {
    p_code: code,
    p_display_name: displayName,
  });
  if (error || !data) throw new Error(error?.message ?? 'Sin datos');
  return data as string;
}

export async function leaveGroup(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('shared_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function setGroupArchived(groupId: string, archived: boolean): Promise<void> {
  const { error } = await supabase
    .from('shared_groups')
    .update({ is_archived: archived })
    .eq('id', groupId);
  if (error) throw new Error(error.message);
}

// ——— Gastos y liquidaciones (van a la cola: funcionan sin internet) ———

export async function addSharedExpense(args: {
  userId: string;
  groupId: string;
  paidBy: string;
  amount: Cents;
  description: string;
  categorySlug: string | null;
  date: string;
  splitType: SplitType;
  shares: Share[];
}): Promise<SharedExpenseRow> {
  const at = nowIso();
  const row: SharedExpenseRow = {
    id: Crypto.randomUUID(),
    group_id: args.groupId,
    paid_by: args.paidBy,
    amount: assertCents(args.amount),
    description: args.description.trim(),
    category_slug: args.categorySlug,
    date: args.date,
    split_type: args.splitType,
    shares: args.shares.map((s) => ({ user_id: s.userId, amount: assertCents(s.amount) })),
    created_by: args.userId,
    created_at: at,
    updated_at: at,
  };
  await offlineWrite({ kind: 'insert', table: 'shared_expenses', row });
  return row;
}

export async function deleteSharedExpense(id: string): Promise<void> {
  await offlineWrite({ kind: 'delete', table: 'shared_expenses', rowId: id });
}

export async function addSettlement(args: {
  userId: string;
  groupId: string;
  fromUser: string;
  toUser: string;
  amount: Cents;
  date: string;
}): Promise<void> {
  const row: SharedSettlementRow = {
    id: Crypto.randomUUID(),
    group_id: args.groupId,
    from_user: args.fromUser,
    to_user: args.toUser,
    amount: assertCents(args.amount),
    date: args.date,
    created_by: args.userId,
    created_at: nowIso(),
  };
  await offlineWrite({ kind: 'insert', table: 'shared_settlements', row });
}

export async function deleteSettlement(id: string): Promise<void> {
  await offlineWrite({ kind: 'delete', table: 'shared_settlements', rowId: id });
}
