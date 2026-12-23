import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CategoryGrid } from '@/components/CategoryGrid';
import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { ProLocked } from '@/components/ProLocked';
import {
  Banner,
  Button,
  Card,
  Divider,
  Icon,
  OptionPill,
  Row,
  Screen,
  Segmented,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useCardsState } from '@/features/cards/data';
import type { Category } from '@/features/data/mappers';
import { useCategories } from '@/features/data/queries';
import { addExpense } from '@/features/data/txMutations';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useGoalsPlan } from '@/features/goals/useGoalsPlan';
import { useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import { activeMsi, canIAfford, formatShortDate, type AffordMode } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { useHasFeature } from '@/lib/plan';
import { fontSize, spacing, useTheme } from '@/theme';

const MONTHS = [3, 6, 9, 12, 18, 24] as const;

/** ¿Me alcanza? (Pro). No guarda nada hasta que el usuario lo confirma. */
export default function MeAlcanza() {
  const allowed = useHasFeature('meAlcanza');
  if (!allowed) {
    return (
      <Screen edges={[]}>
        <ProLocked feature="meAlcanza" />
        <ProLocked feature="proyeccion" compact />
      </Screen>
    );
  }
  return <Calculator />;
}

function Calculator() {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const money = useMoneyText();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const categories = useCategories();
  const cardsState = useCardsState(cs.today);
  const goals = useGoalsPlan(cs.period?.id);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [mode, setMode] = useState<AffordMode>('efectivo');
  const [cardId, setCardId] = useState<string | null>(null);
  const [months, setMonths] = useState<number>(6);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cs.input || !cs.period || !categories.data) return <LoadState />;
  const input = cs.input;
  const period = cs.period;
  const cards = cardsState.cards.filter((c) => c.row.is_active);
  const selected = cards.find((c) => c.row.id === cardId) ?? cards[0];
  const usesCard = mode !== 'efectivo' && !!selected;
  const msiNow = activeMsi(
    cardsState.cards.map((c) => c.card),
    cardsState.purchases,
    cs.today,
  ).monthlyTotal;

  const result =
    amount !== null && amount > 0
      ? canIAfford({
          input,
          amount,
          mode: usesCard ? mode : 'efectivo',
          months,
          card: usesCard && selected ? selected : undefined,
          goals,
          msiMonthlyNow: msiNow,
        })
      : null;

  const save = async (category: Category) => {
    if (!result || amount === null) return;
    setBusy(true);
    setError(null);
    try {
      await addExpense({
        userId,
        periodId: period.id,
        amount,
        categoryId: category.id,
        templateId: null,
        note: null,
        date: cs.today,
        cardId: usesCard && selected ? selected.row.id : null,
        msiMonths: usesCard && mode === 'msi' ? months : null,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      track('expense_added', {
        kind: 'suelto',
        via: 'me_alcanza',
        exceeded: !result.fits,
        card: usesCard,
        msi: usesCard && mode === 'msi',
      });
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch {
      setError('No pudimos guardar el gasto.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <MoneyInput
        big
        value={amount}
        onChange={(v) => {
          setAmount(v);
          setConfirming(false);
        }}
        autoFocus
        placeholder="0"
      />
      <Segmented<AffordMode>
        options={[
          { value: 'efectivo', label: 'Efectivo' },
          { value: 'tarjeta', label: 'Tarjeta' },
          { value: 'msi', label: 'A meses' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode !== 'efectivo' ? (
        cards.length === 0 ? (
          <Button
            title="Agregar tarjeta"
            icon="add"
            variant="secondary"
            onPress={() => router.push('/tarjetas/editar')}
          />
        ) : (
          <>
            {cards.length > 1 ? (
              <Row style={{ flexWrap: 'wrap' }}>
                {cards.map((c) => (
                  <OptionPill
                    key={c.row.id}
                    label={c.row.name}
                    icon="card-outline"
                    selected={selected?.row.id === c.row.id}
                    onPress={() => setCardId(c.row.id)}
                  />
                ))}
              </Row>
            ) : null}
            {mode === 'msi' ? (
              <Row style={{ flexWrap: 'wrap' }}>
                {MONTHS.map((m) => (
                  <OptionPill
                    key={m}
                    label={`${m} meses`}
                    selected={months === m}
                    onPress={() => setMonths(m)}
                  />
                ))}
              </Row>
            ) : null}
          </>
        )
      ) : null}

      {result ? (
        <Card style={{ gap: spacing.md }}>
          <Row gap={spacing.sm}>
            <Icon
              name={result.fits ? 'checkmark-circle' : 'alert-circle'}
              color={result.fits ? colors.positive : colors.warning}
              size={24}
            />
            <T variant="subtitle" style={{ flex: 1 }}>
              {result.fits ? 'Te alcanza' : `Te faltarían ${money(result.shortfall)}`}
            </T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <T>Saldo libre</T>
            <Row gap={spacing.sm}>
              <Money cents={result.saldoBefore} tone="muted" size={fontSize.sm} />
              <Icon name="arrow-forward" size={14} color={colors.textMuted} />
              <Money cents={result.saldoAfter} weight="800" />
            </Row>
          </Row>
          <Divider />
          <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
            <Icon name="flag-outline" size={18} color={colors.link} />
            <T style={{ flex: 1 }}>
              {result.goals.kind === 'ahorro'
                ? `Tendrías que tomar ${money(result.goals.amount)} de tus metas`
                : result.goals.kind === 'plan'
                  ? `Apartarías ${money(result.goals.amount)} menos para tus metas`
                  : 'No toca tus metas'}
            </T>
          </Row>
          {result.card ? (
            <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
              <Icon name="card-outline" size={18} color={colors.link} />
              <T style={{ flex: 1 }}>
                {result.msi
                  ? `Primera mensualidad el ${formatShortDate(result.card.dueDate)}`
                  : `Lo pagas el ${formatShortDate(result.card.dueDate)}: tu estado queda en ${money(result.card.statementAfter)}`}
              </T>
            </Row>
          ) : null}
          {result.msi ? (
            <View style={{ gap: 2 }}>
              <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
                <Icon name="calendar-outline" size={18} color={colors.link} />
                <T style={{ flex: 1 }}>
                  Tus meses sin intereses suben de {money(result.msi.before)} a{' '}
                  {money(result.msi.after)} al mes
                </T>
              </Row>
              <T variant="caption" style={{ marginLeft: 26 }}>
                {money(result.msi.monthly)} durante {result.msi.months} meses
              </T>
            </View>
          ) : null}
        </Card>
      ) : (
        <T variant="caption" align="center">
          Escribe cuánto cuesta. No se guarda nada.
        </T>
      )}

      {result ? (
        confirming ? (
          <>
            <T style={{ fontWeight: '600' }}>¿En qué categoría?</T>
            <CategoryGrid categories={categories.data} onSelect={save} disabled={busy} />
            <Button title="Cancelar" variant="ghost" onPress={() => setConfirming(false)} />
          </>
        ) : (
          <Button
            title="Registrar este gasto"
            variant="secondary"
            icon="add-circle"
            onPress={() => setConfirming(true)}
          />
        )
      ) : null}
    </Screen>
  );
}
