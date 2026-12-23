import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Card, CategoryIcon, Chip, Field, Row, Screen, T } from '@/components/ui';
import { categoryOf, txLabel } from '@/features/data/labels';
import type { TransactionRow } from '@/features/data/mappers';
import { useCategories, useTemplates } from '@/features/data/queries';
import {
  deleteManualTx,
  discardTx,
  markPaid,
  payBill,
  reestimateBills,
  revertToPending,
  updateTx,
} from '@/features/data/txMutations';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import {
  displayStatus,
  dueChip,
  expenseImpact,
  formatForeign,
  formatRate,
  formatShortDate,
  parseRate,
  rateInput,
  toMxn,
  type ForeignCurrency,
} from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';
import { spacing } from '@/theme';

export default function PagoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useQuery({
    queryKey: ['transactions', 'one', id],
    queryFn: async (): Promise<TransactionRow> =>
      must(await supabase.from('transactions').select('*').eq('id', id).single()),
  });
  if (!tx.data) return <LoadState />;
  return <Detail key={tx.data.id + tx.data.updated_at} tx={tx.data} />;
}

function Detail({ tx }: { tx: TransactionRow }) {
  const router = useRouter();
  const qc = useQueryClient();
  const templates = useTemplates();
  const categories = useCategories();
  const cs = useCurrentSummary();
  const money = useMoneyText();
  // Movimiento en otra moneda: se edita el monto original y el tipo de cambio de ESTE movimiento
  const foreign =
    tx.currency && tx.original_amount !== null && tx.fx_rate_micro !== null
      ? {
          currency: tx.currency as ForeignCurrency,
          original: tx.original_amount,
          rate: tx.fx_rate_micro,
        }
      : null;
  const [amount, setAmount] = useState<number | null>(foreign ? foreign.original : tx.amount);
  const [rateText, setRateText] = useState(foreign ? rateInput(foreign.rate) : '');
  const rateMicro = foreign ? parseRate(rateText) : null;
  const [note, setNote] = useState(tx.note ?? '');
  const [confirmOver, setConfirmOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!templates.data || !categories.data) return <LoadState />;
  const today = cs.today;
  const status = displayStatus({ status: tx.status, date: tx.date }, today);
  const cat = categoryOf(tx, categories.data);
  const name = txLabel(tx, templates.data, categories.data);
  const isPending = tx.status === 'pendiente';
  const fromTemplate = !!tx.dedupe_key;
  const inCurrent = cs.period?.id === tx.period_id;
  const isBill =
    !!tx.template_id && templates.data.find((t) => t.id === tx.template_id)?.kind === 'recibo';

  const done = async () => {
    await qc.invalidateQueries();
    router.back();
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await done();
    } catch {
      setError('No pudimos guardar. Intenta de nuevo.');
      setBusy(false);
    }
  };

  const impact =
    isPending && inCurrent && cs.input && amount !== null
      ? expenseImpact(cs.input, { amount, payingPendingAmount: tx.amount })
      : null;

  const pay = () => {
    if (amount === null || amount <= 0) {
      setError('Escribe el monto que pagaste.');
      return;
    }
    if (impact?.exceeds && !confirmOver) {
      setConfirmOver(true);
      return;
    }
    run(async () => {
      if (isBill) await payBill(tx, amount);
      else await markPaid(tx, amount !== tx.amount ? amount : undefined);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      track('payment_marked_paid', { source: 'detalle', edited: amount !== tx.amount });
    });
  };

  const save = () => {
    if (amount === null || amount === 0) {
      setError('El monto no puede quedar vacío.');
      return;
    }
    if (foreign && !rateMicro) {
      setError('Revisa el tipo de cambio.');
      return;
    }
    run(async () => {
      if (foreign && rateMicro) {
        await updateTx(
          tx.id,
          { amount: toMxn(amount, rateMicro), note: note.trim() || null },
          { currency: foreign.currency, originalAmount: amount, rateMicro },
        );
        return;
      }
      await updateTx(tx.id, { amount, note: note.trim() || null });
      if (isBill) await reestimateBills(tx.template_id);
    });
  };

  const remove = () =>
    Alert.alert(
      fromTemplate ? '¿Descartar este pago?' : '¿Borrar este movimiento?',
      fromTemplate ? undefined : 'Se quitará de tu historial.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: fromTemplate ? 'Descartar' : 'Borrar',
          style: 'destructive',
          onPress: () => run(() => (fromTemplate ? discardTx(tx) : deleteManualTx(tx))),
        },
      ],
    );

  const chip = dueChip(tx.date, today);

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: name }} />
      <Card style={{ gap: spacing.md, alignItems: 'center' }}>
        {cat ? <CategoryIcon icon={cat.icon} color={cat.color} size={56} /> : null}
        <T variant="subtitle" align="center">
          {name}
        </T>
        <Money cents={tx.amount} size={34} weight="800" signed={tx.type !== 'gasto'} />
        <Row>
          {status === 'pagado' ? <Chip label="Pagado" tone="positive" icon="checkmark" /> : null}
          {status === 'vencido' ? <Chip label="Vencido" tone="danger" icon="alert-circle" /> : null}
          {status === 'pendiente' ? <Chip label={chip.label} tone={chip.tone} icon="time" /> : null}
          {status === 'descartado' ? <Chip label="Descartado" /> : null}
          <T variant="caption">{formatShortDate(tx.date)}</T>
        </Row>
        {cat ? <T variant="caption">{cat.name}</T> : null}
        {foreign ? (
          <T variant="caption">
            {formatForeign(foreign.original, foreign.currency)} × {formatRate(foreign.rate)}
          </T>
        ) : null}
      </Card>

      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}

      {tx.status !== 'descartado' ? (
        <>
          <MoneyInput
            label={
              foreign
                ? `Monto (${foreign.currency})`
                : isBill && isPending
                  ? 'Monto del recibo (estimado)'
                  : isPending
                    ? 'Monto a pagar'
                    : 'Monto'
            }
            value={amount}
            onChange={(v) => {
              setAmount(v);
              setConfirmOver(false);
            }}
            allowNegative={tx.type === 'ajuste'}
            symbol={foreign ? (foreign.currency === 'USD' ? 'US$' : '€') : undefined}
          />
          {foreign ? (
            <Field
              label="Tipo de cambio"
              value={rateText}
              onChangeText={setRateText}
              keyboardType="decimal-pad"
              maxLength={10}
              error={rateMicro ? undefined : 'Revisa el tipo de cambio'}
              hint={
                amount && rateMicro
                  ? `Son ${money(toMxn(amount, rateMicro))} en pesos`
                  : 'Si tu banco te cobró otro, cámbialo aquí.'
              }
            />
          ) : null}
          <Field label="Nota (opcional)" value={note} onChangeText={setNote} maxLength={200} />
        </>
      ) : null}

      {confirmOver && impact ? (
        <Banner
          tone="warning"
          icon="warning"
          title={`Con este pago te faltarían ${money(impact.shortfall)}`}
        />
      ) : null}

      {isPending ? (
        <>
          <Button
            title={confirmOver ? 'Marcar pagado de todos modos' : 'Marcar pagado'}
            icon="checkmark-circle"
            onPress={pay}
            loading={busy}
          />
          <Button title="Descartar este pago" variant="ghost" onPress={remove} />
        </>
      ) : tx.status === 'pagado' ? (
        <>
          <Button title="Guardar cambios" onPress={save} loading={busy} />
          {fromTemplate && tx.type === 'gasto' ? (
            <Button
              title="Marcar como no pagado"
              variant="secondary"
              icon="arrow-undo"
              onPress={() => run(() => revertToPending(tx))}
            />
          ) : null}
          {!fromTemplate ? (
            <Button title="Borrar movimiento" variant="danger" icon="trash" onPress={remove} />
          ) : null}
        </>
      ) : (
        <View />
      )}
    </Screen>
  );
}
