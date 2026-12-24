import { useMemo } from 'react';

import { useAnnualState } from '@/features/annual/data';
import { duesFor, useCardsState } from '@/features/cards/data';
import { loansForSummary, useLoans } from '@/features/loans/hooks';
import { sharedForSummary } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  computePeriodSummary,
  todayIn,
  type CardDue,
  type PeriodSummary,
  type SummaryInput,
} from '@/lib/finance';
import { sumCents } from '@/lib/money';
import { useHasFeature } from '@/lib/plan';

import type { PeriodRow, Profile, TransactionRow } from './mappers';
import { buildSummaryInput } from './summaryInput';
import {
  useCategories,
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
  const annualPro = useHasFeature('gastosAnuales');
  const annual = useAnnualState(profile.data, period, today);
  const loans = useLoans();
  const shared = useShared();
  const categories = useCategories();
  const { userId } = useAuth();

  return useMemo(() => {
    const loading =
      profile.isLoading ||
      periodLoading ||
      txs.isLoading ||
      templates.isLoading ||
      movements.isLoading ||
      cards.loading ||
      annual.loading ||
      loans.loading ||
      shared.loading;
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
      // Lo ya apartado siempre cuenta (es dinero separado); lo que falta apartar, solo con Pro
      annualNet: annual.netThisPeriod,
      annualDue: annualPro ? annual.due : 0,
      ...loansForSummary(loans, period.id, { start: period.start_date, end: period.end_date }),
      // Solo tu parte cuenta en presupuestos; lo que pagaste por otros sale de la cuenta
      ...sharedForSummary({
        expenses: shared.expenses,
        settlements: shared.settlements,
        me: userId ?? '',
        range: { start: period.start_date, end: period.end_date },
        categories: categories.data ?? [],
        templates: templates.data,
      }),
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
    annual,
    annualPro,
    loans,
    shared,
    categories.data,
    userId,
    today,
  ]);
}
