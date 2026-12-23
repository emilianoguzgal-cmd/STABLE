import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { ProGate } from '@/components/ProLocked';
import { Banner, Button, Card, EmptyState, Row, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { annualKeys, payAnnual, useAnnualState } from '@/features/annual/data';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneyText } from '@/features/privacy';
import { formatShortDate, nextAnnualDate } from '@/lib/finance';
import { centsToInput, type Cents } from '@/lib/money';
import { fontSize, spacing } from '@/theme';

/** Pagar un gasto anual con lo apartado (Pro). */
export default function PagarAnual() {
  return (
    <Screen edges={[]}>
      <ProGate feature="gastosAnuales">
        <PayAnnual />
      </ProGate>
    </Screen>
  );
}

function PayAnnual() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const money = useMoneyText();
  const cs = useCurrentSummary();
  const state = useAnnualState(cs.profile, cs.period, cs.today);
  const item = state.items.find((i) => i.row.id === id);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.loading || !cs.period) return <LoadState />;
  if (!item) return <EmptyState icon="calendar-number" title="No lo encontramos" />;
  const period = cs.period;
  const paid = amount ?? item.row.amount;
  const fromSaved = Math.min(item.plan.saved, paid);
  const extra = paid - fromSaved;

  const pay = async () => {
    if (!(paid > 0)) return setError('Escribe cuánto pagaste.');
    setBusy(true);
    setError(null);
    try {
      await payAnnual({
        userId,
        periodId: period.id,
        expense: item.row,
        amountPaid: paid,
        saved: item.plan.saved,
        date: cs.today,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      await qc.invalidateQueries({ queryKey: annualKeys.all });
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      if (router.canGoBack()) router.back();
      else router.replace('/anuales');
    } catch {
      setError('No pudimos guardar el pago.');
      setBusy(false);
    }
  };

  return (
    <>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.xs }}>
        <T variant="label">{item.row.name}</T>
        <Money cents={item.row.amount} size={fontSize.xxl} weight="800" />
        <T variant="caption">Apartado: {money(item.plan.saved)}</T>
      </Card>
      <MoneyInput
        label="¿Cuánto pagaste? (si cambió)"
        value={amount}
        onChange={setAmount}
        placeholder={centsToInput(item.row.amount)}
      />
      <Card style={{ gap: spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>De lo apartado</T>
          <Money cents={fromSaved} />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>De tu Saldo libre</T>
          <Money cents={extra} />
        </Row>
        {item.plan.saved > paid ? (
          <T variant="caption">
            Te sobran {money(item.plan.saved - paid)}: regresan a tu Saldo libre.
          </T>
        ) : null}
      </Card>
      <T variant="caption">
        El siguiente será el {formatShortDate(nextAnnualDate(item.row.due_date))}.
      </T>
      <Button title={`Pagar ${money(paid)}`} icon="checkmark-circle" onPress={pay} loading={busy} />
    </>
  );
}
