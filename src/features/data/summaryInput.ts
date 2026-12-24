import { todayIn, type SummaryInput } from '@/lib/finance';
import type { Cents } from '@/lib/money';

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
  /** Pagos de tarjeta por pagar en el periodo */
  cardDues?: Cents;
  /** Apartados de gastos anuales que faltan en el periodo */
  annualDue?: Cents;
  /** Apartados anuales netos del periodo */
  annualNet?: Cents;
  /** Préstamos: movimiento en la cuenta del periodo */
  loansNet?: Cents;
  /** Préstamos que debes con fecha dentro del periodo (lo que falta) */
  loansDue?: Cents;
  /** Grupos compartidos */
  sharedNet?: Cents;
  sharedDue?: Cents;
  sharedSpend?: { templateId: string | null; amount: Cents }[];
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
    cardDues: args.cardDues ?? 0,
    annualDue: args.annualDue ?? 0,
    annualNet: args.annualNet ?? 0,
    loansNet: args.loansNet ?? 0,
    loansDue: args.loansDue ?? 0,
    sharedNet: args.sharedNet ?? 0,
    sharedDue: args.sharedDue ?? 0,
    sharedSpend: args.sharedSpend ?? [],
  };
}
