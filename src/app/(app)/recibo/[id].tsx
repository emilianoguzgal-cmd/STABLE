import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Screen, T } from '@/components/ui';
import { txLabel } from '@/features/data/labels';
import type { TransactionRow } from '@/features/data/mappers';
import { useCategories, useTemplates } from '@/features/data/queries';
import { payBill } from '@/features/data/txMutations';
import { useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import { formatShortDate } from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

/**
 * Pagar un recibo variable: pide el monto real con el estimado ya escrito,
 * para confirmarlo con un toque o corregirlo si llegó distinto.
 */
export default function PagarRecibo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useQuery({
    queryKey: ['transactions', 'one', id],
    queryFn: async (): Promise<TransactionRow> =>
      must(await supabase.from('transactions').select('*').eq('id', id).single()),
  });
  if (!tx.data) return <LoadState />;
  return <Confirm key={tx.data.id} tx={tx.data} />;
}

function Confirm({ tx }: { tx: TransactionRow }) {
  const router = useRouter();
  const qc = useQueryClient();
  const templates = useTemplates();
  const categories = useCategories();
  const money = useMoneyText();
  const [amount, setAmount] = useState<number | null>(tx.amount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!templates.data || !categories.data) return <LoadState />;
  const name = txLabel(tx, templates.data, categories.data);

  if (tx.status !== 'pendiente') {
    return (
      <Screen edges={[]}>
        <Stack.Screen options={{ title: name }} />
        <Banner tone="positive" icon="checkmark-circle" title={`${name} ya está pagado`} />
        <Button title="Listo" onPress={() => router.back()} />
      </Screen>
    );
  }

  const confirm = async () => {
    if (amount === null || amount <= 0) {
      setError('Escribe el monto de tu recibo.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await payBill(tx, amount);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      track('payment_marked_paid', { source: 'recibo', edited: amount !== tx.amount });
      await qc.invalidateQueries();
      router.back();
    } catch {
      setError('No pudimos guardar. Revisa tu conexión e intenta de nuevo.');
      setBusy(false);
    }
  };

  const changed = amount !== null && amount !== tx.amount;

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: name }} />
      <T variant="title">¿Cuánto llegó tu recibo?</T>
      <T variant="caption">
        Vence el {formatShortDate(tx.date)}. Estimamos {money(tx.amount)} con tus recibos
        anteriores. Si llegó distinto, corrígelo.
      </T>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <MoneyInput label="Monto del recibo" value={amount} onChange={setAmount} />
      <Button
        title={amount ? `Pagué ${money(amount)}` : 'Marcar pagado'}
        icon="checkmark-circle"
        onPress={confirm}
        loading={busy}
      />
      {changed ? (
        <Button title="Usar el estimado" variant="ghost" onPress={() => setAmount(tx.amount)} />
      ) : null}
    </Screen>
  );
}
