import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { ProGate } from '@/components/ProLocked';
import { Banner, Button, Card, EmptyState, Screen, Segmented, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { payStatement, useCardsState } from '@/features/cards/data';
import { useCategories } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import { formatShortDate, paymentOutcome } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { fontSize, spacing } from '@/theme';

type Mode = 'total' | 'minimo' | 'otro';

/** Pagar un estado de cuenta: total, mínimo u otro monto (Pro). */
export default function PagarTarjeta() {
  return (
    <Screen edges={[]}>
      <ProGate feature="tarjetas">
        <PayForm />
      </ProGate>
    </Screen>
  );
}

function PayForm() {
  const { id, cut } = useLocalSearchParams<{ id: string; cut: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const money = useMoneyText();
  const cs = useCurrentSummary();
  const categories = useCategories();
  const state = useCardsState(cs.today);
  const [mode, setMode] = useState<Mode>('total');
  const [custom, setCustom] = useState<Cents | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.loading || !cs.period) return <LoadState />;
  const entry = state.cards.find((c) => c.row.id === id);
  const statement = entry?.statements.find((s) => s.cutDate === cut);
  if (!entry || !statement) return <EmptyState icon="card" title="No encontramos el estado" />;
  if (statement.settled) return <EmptyState icon="checkmark-circle" title="Ya está pagado" />;

  const amount = mode === 'total' ? statement.total : custom;
  const outcome = amount !== null && amount > 0 ? paymentOutcome(statement.total, amount) : null;
  const period = cs.period;

  const pay = async () => {
    if (amount === null || amount <= 0) return setError('Escribe cuánto pagaste.');
    setBusy(true);
    setError(null);
    try {
      await payStatement({
        userId,
        periodId: period.id,
        card: entry.row,
        statementCut: statement.cutDate,
        amount,
        categoryId: categories.data?.find((c) => c.slug === 'tarjetas_prestamos')?.id ?? null,
        date: cs.today,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      track('card_statement_paid', { mode, partial: outcome?.interestWarning ?? false });
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch {
      setError('No pudimos guardar el pago. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.xs }}>
        <T variant="label">
          {entry.row.name} · corte {formatShortDate(statement.cutDate)}
        </T>
        <Money cents={statement.total} size={fontSize.xxl} weight="800" />
        <T variant="caption">Paga antes del {formatShortDate(statement.dueDate)}</T>
      </Card>

      <T variant="label">¿Cuánto pagas?</T>
      <Segmented<Mode>
        options={[
          { value: 'total', label: 'Total' },
          { value: 'minimo', label: 'Mínimo' },
          { value: 'otro', label: 'Otro monto' },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setCustom(null);
        }}
      />
      {mode !== 'total' ? (
        <MoneyInput
          label={mode === 'minimo' ? 'Pago mínimo de tu estado de cuenta' : 'Monto'}
          value={custom}
          onChange={setCustom}
          autoFocus
        />
      ) : null}

      {outcome?.interestWarning ? (
        <Banner
          tone="warning"
          icon="alert-circle"
          title={`${money(outcome.carry)} pasan a tu siguiente estado`}
          body="Tu banco te cobrará intereses. Cuando lleguen, regístralos como gasto en Recargos e intereses."
        />
      ) : null}

      <Button
        title={amount ? `Pagar ${money(amount)}` : 'Pagar'}
        icon="checkmark-circle"
        onPress={pay}
        loading={busy}
        disabled={amount === null || amount <= 0}
      />
    </>
  );
}
