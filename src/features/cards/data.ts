import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { withPending } from '@/features/offline/runtime';
import { useAuth } from '@/features/auth/AuthProvider';
import type { TransactionRow } from '@/features/data/mappers';
import {
  buildStatements,
  cardDuesForPeriod,
  type CardDue,
  type CardPayment,
  type CardPurchase,
  type CreditCard,
  type ISODate,
  type PeriodRange,
  type Statement,
} from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { toCardPayment, toCardPurchase, toCreditCard, type CardRow } from './service';

export * from './service';

export const cardKeys = {
  cards: ['cards'] as const,
  cardTx: ['transactions', 'cards'] as const,
};

/** Tarjetas del usuario (activas e inactivas: una inactiva puede seguir debiendo). */
export function useCards() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: cardKeys.cards,
    enabled: !!userId,
    queryFn: async (): Promise<CardRow[]> =>
      must(await supabase.from('credit_cards').select('*').order('created_at')),
  });
}

/** Todos los movimientos con tarjeta (compras y pagos), de cualquier periodo. */
export function useCardTransactions() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: cardKeys.cardTx,
    enabled: !!userId,
    queryFn: async (): Promise<TransactionRow[]> =>
      // + compras con tarjeta hechas sin internet que aún no suben
      withPending(
        'transactions',
        must(
          await supabase
            .from('transactions')
            .select('*')
            .not('card_id', 'is', null)
            .neq('status', 'descartado')
            .order('date', { ascending: true })
            .limit(5000),
        ),
        (r) => r.card_id !== null,
      ).filter((r) => r.card_id !== null && r.status !== 'descartado'),
  });
}

export interface CardWithStatements {
  row: CardRow;
  card: CreditCard;
  statements: Statement[];
}

export interface CardsState {
  /** Sigue cargando (para no mostrar un Saldo libre sin los pagos de tarjeta) */
  loading: boolean;
  error: boolean;
  cards: CardWithStatements[];
  purchases: CardPurchase[];
}

/** Tarjetas con sus estados de cuenta calculados a la fecha `today`. */
export function useCardsState(today: ISODate): CardsState {
  const cards = useCards();
  const txs = useCardTransactions();
  return useMemo(() => {
    const rows = cards.data ?? [];
    const tx = txs.data ?? [];
    const purchases = tx.map(toCardPurchase).filter((p): p is CardPurchase => p !== null);
    const payments = tx.map(toCardPayment).filter((p): p is CardPayment => p !== null);
    return {
      loading: cards.isLoading || txs.isLoading,
      error: cards.isError || txs.isError,
      purchases,
      cards: rows.map((row) => {
        const card = toCreditCard(row);
        return { row, card, statements: buildStatements(card, purchases, payments, today) };
      }),
    };
  }, [cards.data, cards.isLoading, cards.isError, txs.data, txs.isLoading, txs.isError, today]);
}

export function duesFor(state: CardsState, period: PeriodRange | undefined): CardDue[] {
  if (!period) return [];
  return cardDuesForPeriod(state.cards, period);
}
