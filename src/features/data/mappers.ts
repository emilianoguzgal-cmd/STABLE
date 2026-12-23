import type { Tables } from '@/lib/supabase/client';
import { isScheduledKind } from '@/lib/finance';
import type {
  FinanceGoal,
  FinanceTemplate,
  FinanceTransaction,
  GoalMovement,
  PeriodConfig,
  PeriodRange,
} from '@/lib/finance';

export type Profile = Tables<'profiles'>;
export type Category = Tables<'categories'>;
export type TemplateRow = Tables<'expense_templates'>;
export type GroupRow = Tables<'expense_groups'>;
export type PeriodRow = Tables<'periods'>;
export type TransactionRow = Tables<'transactions'>;
export type GoalRow = Tables<'goals'>;
export type GoalMovementRow = Tables<'goal_movements'>;

export function periodConfigOf(p: Profile): PeriodConfig {
  return p.period_type === 'mensual'
    ? { type: 'mensual', startDay: p.period_start_day1 }
    : { type: 'quincenal', startDay1: p.period_start_day1, startDay2: p.period_start_day2 };
}

export const rangeOf = (p: PeriodRow): PeriodRange => ({ start: p.start_date, end: p.end_date });

export function toFinanceTx(r: TransactionRow): FinanceTransaction {
  return {
    id: r.id,
    type: r.type,
    amount: r.amount,
    status: r.status,
    date: r.date,
    templateId: r.template_id,
    categoryId: r.category_id,
    incomeTag: r.income_tag,
    note: r.note,
    cardKind: r.card_kind === 'compra' || r.card_kind === 'pago' ? r.card_kind : null,
  };
}

export function toFinanceTemplate(r: TemplateRow): FinanceTemplate {
  return {
    id: r.id,
    kind: r.kind,
    name: r.name,
    amount: r.amount,
    categoryId: r.category_id,
    groupId: r.group_id,
    isAutopay: r.is_autopay,
    isActive: r.is_active,
    schedule:
      isScheduledKind(r.kind) && r.frequency && r.anchor_date
        ? {
            frequency: r.frequency,
            dueDay: r.due_day ?? Number(r.anchor_date.slice(8, 10)),
            dueDay2: r.due_day2,
            anchorDate: r.anchor_date,
            everyNMonths: r.every_n_months,
          }
        : null,
  };
}

export const toGoalMovement = (r: GoalMovementRow): GoalMovement => ({
  id: r.id,
  goalId: r.goal_id,
  amount: r.amount,
  periodId: r.period_id,
  createdAt: r.created_at,
});

export const toFinanceGoal = (r: GoalRow): FinanceGoal => ({
  id: r.id,
  name: r.name,
  targetAmount: r.target_amount,
  targetDate: r.target_date,
});
