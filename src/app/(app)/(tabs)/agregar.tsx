import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { ProLocked } from '@/components/ProLocked';
import { CurrencyPicker, useFxCapture } from '@/features/fx/capture';
import { CategoryGrid } from '@/components/CategoryGrid';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import {
  Banner,
  Button,
  Card,
  CategoryIcon,
  Field,
  Icon,
  OptionPill,
  Row,
  Screen,
  Segmented,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import type { Category, TemplateRow, TransactionRow } from '@/features/data/mappers';
import { useCards } from '@/features/cards/data';
import { useCategories, useRecentTransactions, useTemplates } from '@/features/data/queries';
import { addExpense, addIncome, deleteManualTx, type TxFx } from '@/features/data/txMutations';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useBudgetAlertsEnabled } from '@/features/notifications/useNotifications';
import { useMoneySpoken, useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import {
  addDays,
  crossedBy,
  expenseImpact,
  formatShortDate,
  topShortcuts,
  type ExpenseImpact,
  type IncomeTag,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { useIsPro } from '@/lib/plan';
import { fontSize, radius, spacing, touch, useTheme } from '@/theme';
import { GuideTarget, useGuide } from '@/features/guides/GuideProvider';

const EXTRA_TAGS: { tag: IncomeTag; label: string }[] = [
  { tag: 'bono', label: 'Bono' },
  { tag: 'aguinaldo', label: 'Aguinaldo' },
  { tag: 'ptu', label: 'PTU' },
  { tag: 'venta', label: 'Venta' },
  { tag: 'freelance', label: 'Freelance' },
  { tag: 'otro', label: 'Otro' },
];

const MSI_OPTIONS = [0, 3, 6, 9, 12, 18, 24] as const;

interface Draft {
  amount: Cents;
  /** Capturado en otra moneda (amount ya está en pesos) */
  fx?: TxFx | null;
  category: Category;
  templateId: string | null;
  via: 'categoria' | 'atajo';
  cardId: string | null;
  msiMonths: number;
}

function variableFor(
  categoryId: string,
  templates: readonly TemplateRow[],
): TemplateRow | undefined {
  return templates.find(
    (t) => t.kind === 'variable' && t.is_active && t.category_id === categoryId,
  );
}

export default function Agregar() {
  const userId = useUserId();
  const router = useRouter();
  const isPro = useIsPro();
  const cards = useCards();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const money = useMoneyText();
  const spoken = useMoneySpoken();
  const categories = useCategories();
  const templates = useTemplates();
  const recent = useRecentTransactions();

  const [tab, setTab] = useState<'gasto' | 'ingreso'>('gasto');
  const [amount, setAmount] = useState<Cents | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [note, setNote] = useState('');
  const [dayOffset, setDayOffset] = useState(0);
  const [budgetChoice, setBudgetChoice] = useState<'auto' | 'ninguno' | string>('auto');
  const [warning, setWarning] = useState<{ draft: Draft; impact: ExpenseImpact } | null>(null);
  const [saved, setSaved] = useState<{
    tx: TransactionRow;
    label: string;
    alert: { level: 80 | 100; text: string } | null;
  } | null>(null);
  const budgetAlertsOn = useBudgetAlertsEnabled();
  const [savedIncome, setSavedIncome] = useState<Cents | null>(null);
  const [savedIncomeTag, setSavedIncomeTag] = useState<IncomeTag | null>(null);
  const [incomeTag, setIncomeTag] = useState<IncomeTag | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const [msiMonths, setMsiMonths] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fxCapture = useFxCapture();

  const shortcuts = useMemo(
    () =>
      topShortcuts(
        (recent.data ?? []).map((t) => ({
          type: t.type,
          status: t.status,
          amount: t.amount,
          categoryId: t.category_id,
          templateId: t.template_id,
          generated: !!t.dedupe_key || t.card_kind === 'pago',
        })),
      ),
    [recent.data],
  );

  useGuide(
    'agregar',
    !!categories.data && !!templates.data && !!cs.period && !!cs.input && tab === 'gasto',
  );
  if (!categories.data || !templates.data || !cs.period || !cs.input || !cs.profile)
    return <LoadState />;
  const period = cs.period;
  const input = cs.input;
  const hasAmount = amount !== null && amount > 0;
  const isVariableIncome = cs.profile.income_type === 'variable';
  const variables = templates.data.filter((t) => t.kind === 'variable' && t.is_active);
  const activeCards = isPro ? (cards.data ?? []).filter((c) => c.is_active) : [];
  const payCard = activeCards.find((c) => c.id === cardId) ?? null;

  // Fechas permitidas: hoy, ayer, antier (sin salir del periodo actual)
  const dateOptions = [0, 1, 2]
    .map((o) => ({ offset: o, date: addDays(cs.today, -o) }))
    .filter((d) => d.date >= period.start_date);
  const date = dateOptions.find((d) => d.offset === dayOffset)?.date ?? cs.today;

  const resolveTemplate = (category: Category): string | null => {
    if (budgetChoice === 'ninguno') return null;
    if (budgetChoice !== 'auto') return budgetChoice;
    return variableFor(category.id, templates.data)?.id ?? null;
  };

  const reset = () => {
    setAmount(null);
    setNote('');
    setDayOffset(0);
    setBudgetChoice('auto');
    setShowMore(false);
    setWarning(null);
    setCardId(null);
    setMsiMonths(0);
    fxCapture.resetRate();
  };

  const commit = async (draft: Draft, exceeded: boolean) => {
    setBusy(true);
    setError(null);
    // ¿Este gasto lleva su presupuesto al 80% o al 100%? (se avisa en la app al guardar)
    const usage = draft.templateId
      ? cs.summary?.variables.find((v) => v.templateId === draft.templateId)
      : undefined;
    const budgetCrossing = budgetAlertsOn && usage ? crossedBy(usage, draft.amount) : null;
    try {
      const tx = await addExpense({
        userId,
        periodId: period.id,
        amount: draft.amount,
        categoryId: draft.category.id,
        templateId: draft.templateId,
        note: note || null,
        date,
        cardId: draft.cardId,
        msiMonths: draft.msiMonths,
        fx: draft.fx ?? null,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      track('expense_added', {
        kind: draft.templateId ? 'variable' : 'suelto',
        via: draft.via,
        exceeded,
        with_note: note.trim() !== '',
        card: draft.cardId !== null,
        msi: draft.msiMonths >= 2,
        currency: draft.fx?.currency ?? 'MXN',
      });
      if (budgetCrossing) track('budget_alert', { level: budgetCrossing.level, via: 'app' });
      setSaved({ tx, label: draft.category.name, alert: budgetCrossing });
      setSavedIncome(null);
      reset();
      await qc.invalidateQueries({ queryKey: ['transactions'] });
    } catch {
      setError('No pudimos guardar el gasto. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const tryAdd = (draft: Draft) => {
    const impact = expenseImpact(input, {
      amount: draft.amount,
      templateId: draft.templateId,
      card: draft.cardId !== null,
    });
    if (impact.exceeds) {
      setWarning({ draft, impact });
      return;
    }
    commit(draft, false);
  };

  const onCategory = (category: Category) => {
    if (amount === null || amount <= 0) {
      setError('Primero escribe el monto.');
      return;
    }
    const mxn = fxCapture.mxn(amount);
    if (mxn === null || mxn <= 0) {
      setError('Escribe el tipo de cambio.');
      return;
    }
    setSaved(null);
    tryAdd({
      amount: mxn,
      fx: fxCapture.fx(amount),
      category,
      templateId: resolveTemplate(category),
      via: 'categoria',
      cardId: payCard?.id ?? null,
      msiMonths: payCard ? msiMonths : 0,
    });
  };

  const onShortcut = (s: (typeof shortcuts)[number]) => {
    const category = categories.data.find((c) => c.id === s.categoryId);
    if (!category) return;
    setSaved(null);
    tryAdd({
      amount: s.amount,
      category,
      templateId: s.templateId ?? variableFor(category.id, templates.data)?.id ?? null,
      via: 'atajo',
      cardId: payCard?.id ?? null,
      msiMonths: payCard ? msiMonths : 0,
    });
  };

  const undo = async () => {
    if (!saved) return;
    await deleteManualTx(saved.tx);
    setSaved(null);
    await qc.invalidateQueries({ queryKey: ['transactions'] });
  };

  const saveIncome = async () => {
    const tag: IncomeTag | null = incomeTag ?? (isVariableIncome ? 'variable' : null);
    if (amount === null || amount <= 0) {
      setError('Escribe el monto.');
      return;
    }
    if (!tag) {
      setError('Elige qué tipo de ingreso es.');
      return;
    }
    const mxn = fxCapture.mxn(amount);
    if (mxn === null || mxn <= 0) {
      setError('Escribe el tipo de cambio.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await addIncome({
        userId,
        periodId: period.id,
        amount: mxn,
        tag,
        note: note || null,
        fx: fxCapture.fx(amount),
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setSaved(null);
      setSavedIncome(mxn);
      setSavedIncomeTag(tag);
      reset();
      setIncomeTag(null);
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      setError(null);
    } catch {
      setError('No pudimos guardar el ingreso.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <Segmented
          options={[
            { value: 'gasto', label: 'Gasto' },
            { value: 'ingreso', label: isVariableIncome ? 'Ingreso' : 'Ingreso extra' },
          ]}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setError(null);
            setWarning(null);
          }}
        />

        {saved ? (
          <Banner
            tone="positive"
            icon="checkmark-circle"
            title={`Guardado en ${saved.label}`}
            action={
              <Row>
                <Money cents={saved.tx.amount} />
                <View style={{ flex: 1 }} />
                <Button title="Deshacer" small variant="ghost" onPress={undo} />
              </Row>
            }
          />
        ) : null}
        {saved?.alert ? (
          <Banner
            tone="warning"
            icon={saved.alert.level === 100 ? 'alert-circle' : 'warning-outline'}
            title={saved.alert.text}
          />
        ) : null}
        {savedIncome !== null ? (
          <Banner
            tone="positive"
            icon="checkmark-circle"
            title={`Ingreso de ${money(savedIncome)} guardado`}
            action={
              (savedIncomeTag === 'aguinaldo' || savedIncomeTag === 'ptu') && isPro ? (
                <Button
                  title="¿Cómo lo repartimos?"
                  small
                  onPress={() =>
                    router.push({ pathname: '/reparto', params: { monto: String(savedIncome) } })
                  }
                />
              ) : undefined
            }
          />
        ) : null}
        {savedIncome !== null &&
        (savedIncomeTag === 'aguinaldo' || savedIncomeTag === 'ptu') &&
        !isPro ? (
          <ProLocked feature="reparto" compact />
        ) : null}
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}

        <GuideTarget id="agregar.monto">
          <MoneyInput
            big
            value={amount}
            onChange={(v) => {
              setAmount(v);
              setError(null);
              setWarning(null);
            }}
            autoFocus
            placeholder="0"
            symbol={fxCapture.foreign === 'USD' ? 'US$' : fxCapture.foreign === 'EUR' ? '€' : '$'}
          />
        </GuideTarget>
        <CurrencyPicker fx={fxCapture} amount={amount} />

        {warning ? (
          <Card style={{ gap: spacing.sm, borderColor: colors.warning }}>
            <Row>
              <Icon name="warning" color={colors.warning} />
              <T style={{ fontWeight: '700', flex: 1 }}>
                Con este gasto te faltarían {money(warning.impact.shortfall)}
              </T>
            </Row>
            <Row>
              <Button
                title="Cancelar"
                variant="secondary"
                small
                style={{ flex: 1 }}
                onPress={() => setWarning(null)}
              />
              <Button
                title="Agregar de todos modos"
                small
                style={{ flex: 1 }}
                loading={busy}
                onPress={() => commit(warning.draft, true)}
              />
            </Row>
          </Card>
        ) : null}

        {tab === 'gasto' ? (
          <>
            {shortcuts.length > 0 && !warning && !fxCapture.foreign ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={{ marginHorizontal: -spacing.lg, flexGrow: 0 }}
                contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
              >
                {shortcuts.map((s) => {
                  const c = categories.data.find((x) => x.id === s.categoryId);
                  if (!c) return null;
                  return (
                    <Pressable
                      key={`${s.categoryId}-${s.amount}`}
                      onPress={() => onShortcut(s)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`Atajo: guardar ${spoken(s.amount)} en ${c.name}`}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        minHeight: touch,
                        paddingLeft: spacing.sm,
                        paddingRight: spacing.lg,
                        borderRadius: radius.pill,
                        backgroundColor: pressed ? colors.cardAlt : colors.card,
                        boxShadow: colors.shadow,
                      })}
                    >
                      <CategoryIcon icon={c.icon} color={c.color} size={32} />
                      <T variant="caption" color={colors.text}>
                        {c.name}
                      </T>
                      <Money cents={s.amount} size={fontSize.sm} weight="700" />
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {!warning ? (
              <>
                <T style={{ fontWeight: '600' }} color={hasAmount ? colors.text : colors.textMuted}>
                  {hasAmount ? 'Toca la categoría para guardar' : 'Escribe cuánto gastaste'}
                </T>
                <GuideTarget id="agregar.categorias">
                  <CategoryGrid
                    categories={categories.data}
                    onSelect={onCategory}
                    disabled={!hasAmount || busy}
                  />
                </GuideTarget>
              </>
            ) : null}

            <GuideTarget id="agregar.mas">
              <Pressable
                onPress={() => setShowMore((s) => !s)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showMore }}
              >
                <Row style={{ justifyContent: 'center', minHeight: touch }}>
                  <T variant="caption">Más opciones</T>
                  <Icon
                    name={showMore ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.textMuted}
                  />
                </Row>
              </Pressable>
            </GuideTarget>
            {payCard && !showMore ? (
              <T variant="caption" align="center">
                Con {payCard.name}
                {msiMonths >= 2 ? ` · ${msiMonths} meses sin intereses` : ''}
              </T>
            ) : null}
            {showMore ? (
              <Card style={{ gap: spacing.md }}>
                <T variant="label">¿Cómo pagaste?</T>
                <Row style={{ flexWrap: 'wrap' }}>
                  <OptionPill
                    label="Efectivo o débito"
                    selected={payCard === null}
                    onPress={() => {
                      setCardId(null);
                      setMsiMonths(0);
                    }}
                  />
                  {activeCards.map((c) => (
                    <OptionPill
                      key={c.id}
                      label={c.name}
                      icon="card-outline"
                      selected={payCard?.id === c.id}
                      onPress={() => setCardId(c.id)}
                    />
                  ))}
                  {!isPro ? (
                    <OptionPill
                      label="Tarjeta de crédito · Pro"
                      icon="lock-closed-outline"
                      selected={false}
                      onPress={() => router.push({ pathname: '/pro', params: { de: 'tarjetas' } })}
                    />
                  ) : activeCards.length === 0 ? (
                    <OptionPill
                      label="Agregar tarjeta"
                      icon="add"
                      selected={false}
                      onPress={() => router.push('/tarjetas/editar')}
                    />
                  ) : null}
                </Row>
                {payCard ? (
                  <>
                    <T variant="label">Meses sin intereses</T>
                    <Row style={{ flexWrap: 'wrap' }}>
                      {MSI_OPTIONS.map((m) => (
                        <OptionPill
                          key={m}
                          label={m === 0 ? 'No' : `${m}`}
                          selected={msiMonths === m}
                          onPress={() => setMsiMonths(m)}
                        />
                      ))}
                    </Row>
                  </>
                ) : null}
                <Field
                  label="Nota"
                  placeholder="Tacos con amigos…"
                  value={note}
                  onChangeText={setNote}
                  maxLength={200}
                />
                <T variant="label">Fecha</T>
                <Row style={{ flexWrap: 'wrap' }}>
                  {dateOptions.map((d) => (
                    <OptionPill
                      key={d.offset}
                      label={
                        d.offset === 0 ? 'Hoy' : d.offset === 1 ? 'Ayer' : formatShortDate(d.date)
                      }
                      selected={dayOffset === d.offset}
                      onPress={() => setDayOffset(d.offset)}
                    />
                  ))}
                </Row>
                {variables.length > 0 ? (
                  <>
                    <T variant="label">¿De qué presupuesto sale?</T>
                    <Row style={{ flexWrap: 'wrap' }}>
                      <OptionPill
                        label="Según categoría"
                        selected={budgetChoice === 'auto'}
                        onPress={() => setBudgetChoice('auto')}
                      />
                      {variables.map((v) => (
                        <OptionPill
                          key={v.id}
                          label={v.name}
                          selected={budgetChoice === v.id}
                          onPress={() => setBudgetChoice(v.id)}
                        />
                      ))}
                      <OptionPill
                        label="Ninguno"
                        selected={budgetChoice === 'ninguno'}
                        onPress={() => setBudgetChoice('ninguno')}
                      />
                    </Row>
                  </>
                ) : null}
              </Card>
            ) : null}
          </>
        ) : (
          <>
            <T variant="label">¿Qué tipo de ingreso es?</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {isVariableIncome ? (
                <OptionPill
                  label="Pago de mi trabajo"
                  selected={incomeTag === null || incomeTag === 'variable'}
                  onPress={() => setIncomeTag('variable')}
                />
              ) : null}
              {EXTRA_TAGS.map((t) => (
                <OptionPill
                  key={t.tag}
                  label={t.label}
                  selected={incomeTag === t.tag}
                  onPress={() => setIncomeTag(t.tag)}
                />
              ))}
            </Row>
            <Field label="Nota (opcional)" value={note} onChangeText={setNote} maxLength={200} />
            <Button title="Guardar ingreso" icon="add-circle" onPress={saveIncome} loading={busy} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
