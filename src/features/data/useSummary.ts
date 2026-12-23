import { useMemo } from 'react';

import { duesFor, useCardsState } from '@/features/cards/data';
import {
  computePeriodSummary,
  todayIn,
  type CardDue,
  type PeriodSummary,
  type SummaryInput,
} from '@/lib/finance';
import { sumCents } from '@/lib/money';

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
  /** Pagos de tarjeta que van en "por pagar" este periodo */
  cardDues: CardDue[];
}

/** Resumen del periodo actual (Tengo, Comprometido, Saldo libre, por día). */
export function useCurrentSummary(): CurrentSummary {
  const profile = useProfile();
  const { period, loading: periodLoading } = useCurrentPeriodRow();
  const txs = usePeriodTransactions(period?.id);
  const templates = useTemplates();
  const movements = useGoalMovements();
  const today = todayIn(profile.data?.timezone);
  const cards = useCardsState(today);

  return useMemo(() => {
    const loading =
      profile.isLoading ||
      periodLoading ||
      txs.isLoading ||
      templates.isLoading ||
      movements.isLoading ||
      cards.loading;
    if (!profile.data || !period || !txs.data || !templates.data || !movements.data) {
      return { loading, transactions: [], today, cardDues: [] };
    }
    // Las tarjetas que ya existen siguen contando aunque Pro esté apagado: es dinero que se debe.
    const cardDues = duesFor(cards, { start: period.start_date, end: period.end_date });
    const input = buildSummaryInput({
      profile: profile.data,
      period,
      transactions: txs.data,
      templates: templates.data,
      movements: movements.data,
      today,
      cardDues: sumCents(cardDues.map((d) => d.amount)),
    });
    return {
      loading,
      profile: profile.data,
      period,
      transactions: txs.data,
      input,
      summary: computePeriodSummary(input),
      today,
      cardDues,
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
    cards,
    today,
  ]);
}
