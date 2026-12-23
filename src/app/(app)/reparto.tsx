import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProGate } from '@/components/ProLocked';
import {
  Banner,
  Button,
  Card,
  Divider,
  IconButton,
  OptionPill,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useGoals } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { SPLIT_GOAL_NAMES, applySplit } from '@/features/goals/split';
import { useMoneyText } from '@/features/privacy';
import { DEFAULT_SPLIT, splitExtra, type SplitPercents } from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

const ROWS: { key: keyof SplitPercents; label: string; hint: string }[] = [
  { key: 'deudas', label: 'Tarjetas o deudas', hint: 'Para pagarlas' },
  { key: 'metas', label: 'Metas', hint: 'A la meta que elijas' },
  { key: 'colchon', label: 'Colchón', hint: 'Para emergencias' },
  { key: 'gusto', label: 'Gusto', hint: 'Libre para ti' },
];

/** Reparto de aguinaldo o PTU (Pro): propuesta editable y apartados con un toque. */
export default function Reparto() {
  return (
    <Screen edges={[]}>
      <ProGate feature="reparto">
        <Split />
      </ProGate>
    </Screen>
  );
}

function Split() {
  const { monto } = useLocalSearchParams<{ monto?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const money = useMoneyText();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const goals = useGoals();
  const [pct, setPct] = useState<SplitPercents>(DEFAULT_SPLIT);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = Number.parseInt(monto ?? '', 10);
  if (!cs.period || !goals.data) return <LoadState />;
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return <Banner tone="warning" icon="alert-circle" title="Falta el monto" />;

  const period = cs.period;
  const total = pct.deudas + pct.metas + pct.colchon + pct.gusto;
  const amounts = splitExtra(amount, pct);
  const reserved = new Set(Object.values(SPLIT_GOAL_NAMES).map((n) => n.toLowerCase()));
  const goalOptions = goals.data.filter(
    (g) => !g.is_archived && !reserved.has(g.name.trim().toLowerCase()),
  );
  const chosen = goalOptions.find((g) => g.id === goalId) ?? goalOptions[0];

  const change = (key: keyof SplitPercents, delta: number) => {
    setPct((p) => {
      const next = Math.max(0, Math.min(100, p[key] + delta));
      const others = total - p[key];
      if (others + next > 100) return p;
      return { ...p, [key]: next };
    });
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      await applySplit({ userId, periodId: period.id, amounts, goalId: chosen?.id ?? null });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      await qc.invalidateQueries({ queryKey: ['goals'] });
      await qc.invalidateQueries({ queryKey: ['goalMovements'] });
      if (router.canGoBack()) router.back();
      else router.replace('/metas');
    } catch {
      setError('No pudimos apartar. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.xs }}>
        <T variant="label">Te llegaron</T>
        <Money cents={amount} size={fontSize.xxl} weight="800" />
      </Card>
      <Card style={{ paddingVertical: spacing.xs }}>
        {ROWS.map((r, i) => (
          <View key={r.key}>
            {i > 0 ? <Divider /> : null}
            <Row style={{ paddingVertical: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{r.label}</T>
                <T variant="caption">{r.hint}</T>
                <Money
                  cents={
                    r.key === 'gusto' ? Math.floor((amount * pct.gusto) / 100) : amounts[r.key]
                  }
                  size={fontSize.md}
                />
              </View>
              <IconButton
                icon="remove-circle-outline"
                label={`Menos a ${r.label}`}
                color={colors.link}
                disabled={pct[r.key] <= 0}
                onPress={() => change(r.key, -5)}
              />
              <T style={{ fontWeight: '700', minWidth: 44, textAlign: 'center' }}>{pct[r.key]}%</T>
              <IconButton
                icon="add-circle-outline"
                label={`Más a ${r.label}`}
                color={colors.link}
                disabled={total >= 100}
                onPress={() => change(r.key, 5)}
              />
            </Row>
          </View>
        ))}
      </Card>
      {total < 100 ? (
        <T variant="caption" align="center">
          {100 - total}% sin asignar: se queda en tu Saldo libre
        </T>
      ) : null}
      {amounts.metas > 0 && goalOptions.length > 1 ? (
        <>
          <T variant="label">¿A qué meta?</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {goalOptions.map((g) => (
              <OptionPill
                key={g.id}
                label={g.name}
                selected={chosen?.id === g.id}
                onPress={() => setGoalId(g.id)}
              />
            ))}
          </Row>
        </>
      ) : null}
      <Button
        title={`Apartar ${money(amounts.deudas + amounts.metas + amounts.colchon)}`}
        icon="checkmark-circle"
        onPress={apply}
        loading={busy}
      />
      <Button title="Ahora no" variant="ghost" onPress={() => router.back()} />
    </>
  );
}
