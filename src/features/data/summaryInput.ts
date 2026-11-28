import { todayIn, type SummaryInput } from '@/lib/finance';

import {
  rangeOf,
  toFinanceTemplate,
  toFinanceTx,
  toGoalMovement,
  type GoalMovementRow,
  type PeriodRow,
  type Profile,
  type TemplateRow,
  type TransactionRow,
} from './mappers';

/** Arma la entrada del motor financiero a partir de filas de la base. */
export function buildSummaryInput(args: {
  profile: Profile;
  period: PeriodRow;
  transactions: readonly TransactionRow[];
  templates: readonly TemplateRow[];
  movements: readonly GoalMovementRow[];
  today?: string;
  /** Para el cierre con ingreso variable: usar solo ingresos reales */
  ignoreEstimate?: boolean;
}): SummaryInput {
  return {
    period: rangeOf(args.period),
    today: args.today ?? todayIn(args.profile.timezone),
    incomeType: args.profile.income_type,
    incomeEstimate:
      args.profile.income_type === 'variable' && !args.ignoreEstimate
        ? args.profile.income_amount
        : 0,
    carryover: args.period.carryover_amount,
    transactions: args.transactions.map(toFinanceTx),
    variableTemplates: args.templates
      .filter((t) => t.kind === 'variable' && t.is_active)
      .map(toFinanceTemplate),
    goalMovements: args.movements.filter((m) => m.period_id === args.period.id).map(toGoalMovement),
  };
}
