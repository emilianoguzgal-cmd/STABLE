import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Card, Field, Row, Screen, Segmented, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { addAdjustment } from '@/features/data/txMutations';
import { useMoneyText } from '@/features/privacy';
import { useCurrentSummary } from '@/features/data/useSummary';
import { adjustmentAmount } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

/**
 * Ajuste de saldo: el usuario corrige su "Tengo". Se guarda como transacción tipo
 * "ajuste" (+ o −) con nota, y se ve en el Historial. Nunca se sobrescribe un número.
 */
export default function AjusteSaldo() {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const cs = useCurrentSummary();
  const money = useMoneyText();
  const [mode, setMode] = useState<'real' | 'diferencia'>('real');
  const [real, setReal] = useState<Cents | null>(null);
  const [diff, setDiff] = useState<Cents | null>(null);
  const [sign, setSign] = useState<'mas' | 'menos'>('mas');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cs.summary || !cs.period) return <LoadState />;
  const tengo = cs.summary.tengo;
  const amount =
    mode === 'real'
      ? adjustmentAmount({ mode, real, tengo })
      : adjustmentAmount({ mode, diff, sign });

  const save = async () => {
    if (amount === null || amount === 0) {
      setError('No hay diferencia que ajustar.');
      return;
    }
    setBusy(true);
    try {
      await addAdjustment({
        userId,
        periodId: cs.period?.id ?? '',
        amount,
        note: note || 'Ajuste de saldo',
      });
      await qc.invalidateQueries();
      router.back();
    } catch {
      setError('No pudimos guardar el ajuste.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      <T variant="caption">
        ¿Tu saldo real no coincide? Pasa. Corrígelo aquí: guardamos un ajuste con nota para que
        siempre sepas qué cambió.
      </T>
      <Card style={{ gap: 4 }}>
        <T variant="label">Hoy STABL calcula que tienes</T>
        <Money cents={tengo} size={28} weight="800" showIcon />
        {cs.summary.carryover > 0 ? (
          <T variant="caption">Incluye {money(cs.summary.carryover)} que te sobraron antes</T>
        ) : null}
      </Card>
      <Segmented
        options={[
          { value: 'real', label: 'Cuánto tengo' },
          { value: 'diferencia', label: 'Sumar o restar' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'real' ? (
        <MoneyInput label="¿Cuánto tienes realmente?" value={real} onChange={setReal} autoFocus />
      ) : (
        <>
          <Segmented
            options={[
              { value: 'mas', label: '+ Sumar' },
              { value: 'menos', label: '− Restar' },
            ]}
            value={sign}
            onChange={setSign}
          />
          <MoneyInput label="Monto" value={diff} onChange={setDiff} autoFocus />
        </>
      )}
      <Field
        label="Nota"
        placeholder="Efectivo que no anoté, comisión del banco…"
        value={note}
        onChangeText={setNote}
        maxLength={200}
      />
      {amount !== null && amount !== 0 ? (
        <Row style={{ gap: spacing.sm }}>
          <T>Se registrará un ajuste de</T>
          <Money cents={amount} signed weight="800" />
        </Row>
      ) : null}
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Button title="Guardar ajuste" onPress={save} loading={busy} />
    </Screen>
  );
}
