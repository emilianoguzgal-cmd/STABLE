import { useMemo } from 'react';

import {
  computePeriodSummary,
  todayIn,
  type PeriodSummary,
  type SummaryInput,
} from '@/lib/finance';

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
import {
  useCurrentPeriodRow,
  useGoalMovements,
  usePeriodTransactions,
  useProfile,
  useTemplates,
} from './queries';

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

export interface CurrentSummary {
  loading: boolean;
  profile?: Profile;
  period?: PeriodRow;
  transactions: TransactionRow[];
  input?: SummaryInput;
  summary?: PeriodSummary;
  today: string;
}

/** Resumen del periodo actual (Tengo, Comprometido, Saldo libre, por día). */
export function useCurrentSummary(): CurrentSummary {
  const profile = useProfile();
  const { period, loading: periodLoading } = useCurrentPeriodRow();
  const txs = usePeriodTransactions(period?.id);
  const templates = useTemplates();
  const movements = useGoalMovements();
  const today = todayIn(profile.data?.timezone);

  return useMemo(() => {
    const loading =
      profile.isLoading ||
      periodLoading ||
      txs.isLoading ||
      templates.isLoading ||
      movements.isLoading;
    if (!profile.data || !period || !txs.data || !templates.data || !movements.data) {
      return { loading, transactions: [], today };
    }
    const input = buildSummaryInput({
      profile: profile.data,
      period,
      transactions: txs.data,
      templates: templates.data,
      movements: movements.data,
      today,
    });
    return {
      loading,
      profile: profile.data,
      period,
      transactions: txs.data,
      input,
      summary: computePeriodSummary(input),
      today,
    };
  }, [
    profile.isLoading,
    profile.data,
    periodLoading,
    period,
    txs.isLoading,
    txs.data,
    templates.isLoading,
    templates.data,
    movements.isLoading,
    movements.data,
    today,
  ]);
}
