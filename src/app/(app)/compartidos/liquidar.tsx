import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useCurrentSummary } from '@/features/data/useSummary';
import { addSettlement } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

/** Liquidar: marcar que alguien pagó su parte. */
export default function Liquidar() {
  const params = useLocalSearchParams<{
    group: string;
    from: string;
    to: string;
    amount: string;
  }>();
  const router = useRouter();
  const me = useUserId();
  const cs = useCurrentSummary();
  const shared = useShared();
  const max = Number(params.amount) || 0;
  const [amount, setAmount] = useState<Cents | null>(max || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = (id: string) => (id === me ? 'Tú' : shared.nameOf(id));
  const iPay = params.from === me;

  const save = async () => {
    if (!amount || amount <= 0) return setError('Escribe el monto.');
    if (amount > max) return setError('Es más de lo que se debe.');
    setBusy(true);
    setError(null);
    try {
      await addSettlement({
        userId: me,
        groupId: params.group,
        fromUser: params.from,
        toUser: params.to,
        amount,
        date: cs.today,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      router.back();
    } catch {
      setError('No pudimos guardar.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      <T variant="subtitle">
        {iPay ? `Le pagas a ${name(params.to)}` : `${name(params.from)} te paga`}
      </T>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <MoneyInput label="Monto" value={amount} onChange={setAmount} />
      <T variant="caption">
        {iPay ? 'Sale de tu cuenta.' : 'Entra a tu cuenta.'} Puede ser una parte.
      </T>
      <Button title="Guardar" onPress={save} loading={busy} />
    </Screen>
  );
}
