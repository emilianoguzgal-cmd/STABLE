import { useMemo } from 'react';

import {
  computePeriodSummary,
  todayIn,
  type PeriodSummary,
  type SummaryInput,
} from '@/lib/finance';

import type { PeriodRow, Profile, TransactionRow } from './mappers';
import { buildSummaryInput } from './summaryInput';
import {
  useCurrentPeriodRow,
  useGoalMovements,
  usePeriodTransactions,
  useProfile,
  useTemplates,
} from './queries';

export { buildSummaryInput };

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
