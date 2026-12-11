import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Celebration } from '@/components/Celebration';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import {
  Banner,
  Button,
  Card,
  Divider,
  Field,
  Icon,
  ListItem,
  OptionPill,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Segmented,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { periodConfigOf, toGoalMovement, type GoalRow } from '@/features/data/mappers';
import { useGoalMovements, useGoals } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { goalMissing } from '@/features/goals/display';
import { recordMilestones } from '@/features/goals/milestones';
import { addGoalMovement, deleteGoal, updateGoal } from '@/features/goals/mutations';
import { useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import {
  celebrationsForGoal,
  clampedDate,
  formatShortDate,
  goalBalance,
  goalProgress,
  milestonesCrossed,
  parseISODate,
  periodNoun,
  perPeriodContribution,
  previewGoalMovement,
  todayIn,
  type Celebration as C,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { fontSize, spacing, useTheme } from '@/theme';

export default function MetaDetalle() {
  const { id, retirar } = useLocalSearchParams<{ id: string; retirar?: string }>();
  const goals = useGoals();
  const goal = goals.data?.find((g) => g.id === id);
  if (!goal) return <LoadState />;
  const suggested = retirar ? Number.parseInt(retirar, 10) : null;
  return (
    <Detail
      key={goal.id}
      goal={goal}
      suggestedWithdraw={Number.isSafeInteger(suggested) ? suggested : null}
    />
  );
}

function Detail({ goal, suggestedWithdraw }: { goal: GoalRow; suggestedWithdraw: Cents | null }) {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const { colors } = useTheme();
  const movements = useGoalMovements();
  const cs = useCurrentSummary();
  const money = useMoneyText();
  const [mode, setMode] = useState<'apartar' | 'retirar'>(
    suggestedWithdraw ? 'retirar' : 'apartar',
  );
  const [amount, setAmount] = useState<Cents | null>(suggestedWithdraw);
  const [confirmOver, setConfirmOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState<C[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(goal.name);
  const [target, setTarget] = useState<Cents | null>(goal.target_amount);

  if (!movements.data || !cs.profile || !cs.period || !cs.summary) return <LoadState />;
  const profile = cs.profile;
  const period = cs.period;
  const config = periodConfigOf(profile);
  const today = todayIn(profile.timezone);
  const mine = movements.data.filter((m) => m.goal_id === goal.id);
  const balance = goalBalance(mine.map(toGoalMovement), goal.id);
  const pct = goalProgress(balance, goal.target_amount);
  const plan = goal.target_date
    ? perPeriodContribution(config, balance, goal.target_amount, goal.target_date, today)
    : null;
  // Apartar resta del Saldo libre; avisamos si lo deja en negativo
  const preview =
    amount !== null && amount > 0
      ? previewGoalMovement({ mode, amount, balance, saldoLibre: cs.summary.saldoLibre })
      : null;

  const submit = async () => {
    setError(null);
    if (!preview) return setError('Escribe un monto.');
    if (!preview.valid) {
      return setError(`Solo puedes retirar hasta ${money(balance)}.`);
    }
    if (preview.leavesNegative && !confirmOver) {
      setConfirmOver(true);
      return;
    }
    setBusy(true);
    try {
      const signed = preview.signed;
      await addGoalMovement({ userId, goalId: goal.id, periodId: period.id, amount: signed });
      track('goal_contribution', {
        direction: mode,
        has_target_date: !!goal.target_date,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const crossed = milestonesCrossed(balance, preview.newBalance, goal.target_amount);
      await recordMilestones(
        crossed.map((p) => ({ date: today, goalName: goal.name, percent: p })),
      );
      const kinds = celebrationsForGoal(crossed);
      if (kinds.length > 0) setCelebrate(kinds);
      setAmount(null);
      setConfirmOver(false);
      await qc.invalidateQueries();
    } catch {
      setError(
        mode === 'retirar'
          ? 'No pudimos retirar. Revisa que no sea más de lo acumulado.'
          : 'No pudimos apartar. Intenta de nuevo.',
      );
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (months?: number | null) => {
    const patch: Parameters<typeof updateGoal>[1] = {};
    if (name.trim()) patch.name = name.trim();
    if (target && target > 0) patch.target_amount = target;
    if (months !== undefined) {
      const t = parseISODate(today);
      patch.target_date = months === null ? null : clampedDate(t.year, t.month + months, t.day);
    }
    await updateGoal(goal.id, patch);
    await qc.invalidateQueries({ queryKey: ['goals'] });
  };

  const remove = () => {
    if (balance > 0) {
      Alert.alert('Primero retira el dinero', `Esta meta tiene ${money(balance)} apartados.`);
      return;
    }
    Alert.alert(`¿Borrar "${goal.name}"?`, 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await deleteGoal(goal.id);
          await qc.invalidateQueries();
          router.back();
        },
      },
    ]);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: goal.name }} />
      {celebrate ? <Celebration kinds={celebrate} onClose={() => setCelebrate(null)} /> : null}

      <Card style={{ gap: spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="label">Llevas</T>
          <T variant="caption">{pct}%</T>
        </Row>
        <Money cents={balance} size={fontSize.hero} weight="800" fit />
        <ProgressBar
          percent={pct}
          color={pct >= 100 ? colors.positive : colors.primary}
          height={12}
        />
        {pct < 100 ? (
          <T style={{ fontWeight: '600' }}>
            Te faltan {money(goalMissing(balance, goal.target_amount))}
          </T>
        ) : null}
        <Row gap={4} style={{ flexWrap: 'wrap' }}>
          <T variant="caption">Meta:</T>
          <Money cents={goal.target_amount} size={14} tone="muted" />
          {goal.target_date ? (
            <T variant="caption">· para el {formatShortDate(goal.target_date)}</T>
          ) : null}
        </Row>
      </Card>

      {plan !== null && pct < 100 ? (
        <Banner
          tone="primary"
          icon="calendar"
          title={`Plan: aparta ${money(plan)} por ${periodNoun(config)}`}
          body="Así llegas a tiempo. Si un periodo no se puede, no pasa nada: el plan se recalcula."
          action={
            <Button
              title={`Apartar ${money(plan)}`}
              small
              variant="secondary"
              onPress={() => {
                setMode('apartar');
                setAmount(plan);
              }}
            />
          }
        />
      ) : null}

      <Segmented
        options={[
          { value: 'apartar', label: 'Apartar' },
          { value: 'retirar', label: 'Retirar' },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setConfirmOver(false);
          setError(null);
        }}
      />
      <MoneyInput
        label={
          mode === 'apartar' ? '¿Cuánto apartas?' : `¿Cuánto retiras? (máximo ${money(balance)})`
        }
        value={amount}
        onChange={(v) => {
          setAmount(v);
          setConfirmOver(false);
        }}
      />
      {mode === 'apartar' ? (
        <T variant="caption">Apartar resta de tu Saldo libre. Retirar lo regresa.</T>
      ) : null}
      {confirmOver ? (
        <Banner
          tone="warning"
          icon="warning"
          title="Esto deja tu Saldo libre en negativo"
          body="Puedes apartarlo de todos modos o elegir un monto menor."
        />
      ) : null}
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Button
        title={confirmOver ? 'Apartar de todos modos' : mode === 'apartar' ? 'Apartar' : 'Retirar'}
        icon={mode === 'apartar' ? 'arrow-down-circle' : 'arrow-up-circle'}
        onPress={submit}
        loading={busy}
      />

      <SectionTitle>Historial</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        {mine.length === 0 ? (
          <T style={{ paddingVertical: spacing.lg }} variant="caption">
            Aún no hay movimientos.
          </T>
        ) : (
          mine.map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divider /> : null}
              <ListItem
                title={m.amount > 0 ? 'Apartado' : 'Retiro'}
                subtitle={`${formatShortDate(todayIn(profile.timezone, new Date(m.created_at)))}${m.note ? ` · ${m.note}` : ''}`}
                left={
                  <Icon
                    name={m.amount > 0 ? 'arrow-down-circle' : 'arrow-up-circle'}
                    color={m.amount > 0 ? colors.positive : colors.warning}
                  />
                }
                right={<Money cents={m.amount} signed />}
              />
            </View>
          ))
        )}
      </Card>

      <SectionTitle
        right={
          <Button
            title={editing ? 'Listo' : 'Editar'}
            small
            variant="ghost"
            onPress={() => setEditing((e) => !e)}
          />
        }
      >
        Ajustes de la meta
      </SectionTitle>
      {editing ? (
        <Card style={{ gap: spacing.md }}>
          <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} />
          <MoneyInput label="Meta" value={target} onChange={setTarget} />
          <Button title="Guardar" small onPress={() => saveEdit()} />
          <T variant="label">Fecha objetivo</T>
          <Row style={{ flexWrap: 'wrap' }}>
            <OptionPill
              label="Sin fecha"
              selected={!goal.target_date}
              onPress={() => saveEdit(null)}
            />
            {[3, 6, 12, 24].map((m) => (
              <OptionPill
                key={m}
                label={`En ${m} meses`}
                selected={false}
                onPress={() => saveEdit(m)}
              />
            ))}
          </Row>
          <Button title="Borrar meta" variant="danger" icon="trash" small onPress={remove} />
        </Card>
      ) : null}
    </Screen>
  );
}
