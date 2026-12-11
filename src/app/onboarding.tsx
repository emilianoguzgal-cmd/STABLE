import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Switch, View } from 'react-native';

import { DayPicker } from '@/components/DayPicker';
import { Logo } from '@/components/Logo';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { SaldoCard } from '@/components/SaldoCard';
import {
  Banner,
  Button,
  Card,
  Divider,
  Field,
  Icon,
  IconButton,
  OptionPill,
  ProgressBar,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { loadCurrentSummary } from '@/features/data/loadSummary';
import { qk } from '@/features/data/queries';
import { askNotificationPermissionOnce } from '@/features/notifications/permissions';
import { PRESET_EXPENSES, type PresetExpense } from '@/features/onboarding/presets';
import { completeOnboarding, saveOnboarding } from '@/features/onboarding/save';
import {
  biometricAvailable,
  isValidPin,
  setBiometricEnabled,
  setPin,
} from '@/features/security/pin';
import { suppressStartLock } from '@/features/security/LockProvider';
import { track } from '@/lib/analytics';
import {
  clampedDate,
  FREQUENCY_LABELS,
  parseISODate,
  isScheduledKind,
  todayIn,
  type PeriodConfig,
  type PeriodSummary,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { spacing, touch, useTheme } from '@/theme';

type Step = 1 | 2 | 3 | 4 | 5;
const GOAL_MONTHS = [0, 3, 6, 12] as const;

export default function Onboarding() {
  const userId = useUserId();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Paso 1
  const [incomeType, setIncomeType] = useState<'fijo' | 'variable'>('fijo');
  const [periodType, setPeriodType] = useState<'quincenal' | 'mensual'>('quincenal');
  const [income, setIncome] = useState<Cents | null>(null);
  const [day1, setDay1] = useState(1);
  const [day2, setDay2] = useState(16);
  const [monthDay, setMonthDay] = useState(1);

  // Paso 2
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [expenses, setExpenses] = useState<PresetExpense[]>(PRESET_EXPENSES);

  // Paso 3
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState<Cents | null>(null);
  const [goalMonths, setGoalMonths] = useState<(typeof GOAL_MONTHS)[number]>(0);

  // Paso 4
  const [pin, setPinText] = useState('');
  const [pin2, setPin2] = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bio, setBio] = useState(false);

  // Paso 5
  const [result, setResult] = useState<{ summary: PeriodSummary; end: string } | null>(null);

  useEffect(() => {
    biometricAvailable()
      .then(setBioAvailable)
      .catch(() => setBioAvailable(false));
  }, []);

  const periodNoun = periodType === 'quincenal' ? 'quincena' : 'mes';
  const periodConfig: PeriodConfig = useMemo(
    () =>
      periodType === 'mensual'
        ? { type: 'mensual', startDay: monthDay }
        : { type: 'quincenal', startDay1: day1, startDay2: day2 },
    [periodType, monthDay, day1, day2],
  );

  const next = async () => {
    setError(null);
    if (step === 1) {
      if (income === null || (incomeType === 'fijo' && income <= 0)) {
        setError(
          incomeType === 'fijo'
            ? 'Escribe cuánto recibes.'
            : 'Escribe tu ingreso mínimo (puede ser 0).',
        );
        return;
      }
      if (periodType === 'quincenal' && day1 === day2) {
        setError('Elige dos días distintos para tus quincenas.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (expenses.some((e) => e.selected && isScheduledKind(e.kind))) {
        // El permiso se pide al crear el primer gasto fijo, no al abrir la app
        await askNotificationPermissionOnce();
      }
      setStep(3);
    } else if (step === 3) {
      if (goalName.trim() !== '' && (goalTarget === null || goalTarget <= 0)) {
        setError('¿Cuánto quieres juntar para tu meta?');
        return;
      }
      setStep(4);
    } else if (step === 4) {
      if (pin !== '' || pin2 !== '') {
        if (!isValidPin(pin)) {
          setError('El PIN debe tener de 4 a 6 números.');
          return;
        }
        if (pin !== pin2) {
          setError('Los PIN no coinciden.');
          return;
        }
      }
      await finish(pin);
    }
  };

  const finish = async (pinToSet: string) => {
    setBusy(true);
    try {
      if (pinToSet !== '') {
        await setPin(pinToSet);
        if (bio) await setBiometricEnabled(true);
      }
      let targetDate: string | null = null;
      if (goalMonths > 0) {
        const t = parseISODate(todayIn());
        targetDate = clampedDate(t.year, t.month + goalMonths, t.day);
      }
      const profile = await saveOnboarding(userId, {
        incomeType,
        incomeAmount: income ?? 0,
        period: periodConfig,
        expenses,
        goal:
          goalName.trim() !== '' && goalTarget
            ? { name: goalName.trim(), target: goalTarget, targetDate }
            : null,
      });
      const r = await loadCurrentSummary(profile);
      if (r) setResult({ summary: r.summary, end: r.period.end_date });
      setStep(5);
    } catch {
      setError('No pudimos guardar. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setBusy(true);
    try {
      suppressStartLock();
      await completeOnboarding(userId);
      track('onboarding_completed', {
        income_type: incomeType,
        period_type: periodType,
        fixed_expenses: expenses.filter((e) => e.selected && e.kind === 'fijo').length,
        bills: expenses.filter((e) => e.selected && e.kind === 'recibo').length,
        variable_budgets: expenses.filter((e) => e.selected && e.kind === 'variable').length,
        has_goal: goalName.trim() !== '',
        has_pin: pin !== '',
      });
      await qc.invalidateQueries();
      await qc.refetchQueries({ queryKey: qk.profile });
    } catch {
      setError('No pudimos terminar. Intenta de nuevo.');
      setBusy(false);
    }
  };

  const updateExpense = (key: string, patch: Partial<PresetExpense>) =>
    setExpenses((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <Row style={{ justifyContent: 'space-between' }}>
          {step > 1 && step < 5 ? (
            <IconButton
              icon="chevron-back"
              label="Atrás"
              onPress={() => setStep((s) => (s > 1 ? ((s - 1) as Step) : s))}
            />
          ) : (
            <Logo size={48} />
          )}
          <T variant="caption">Paso {step} de 5</T>
        </Row>
        <ProgressBar percent={step * 20} />

        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}

        {step === 1 ? (
          <>
            <T variant="title">Cuéntanos de tu ingreso</T>
            <T variant="caption">Con esto calculamos cuánto puedes gastar sin quedarte corto.</T>
            <Card style={{ gap: spacing.md }}>
              <T style={{ fontWeight: '600' }}>¿Cómo es tu ingreso?</T>
              <Row style={{ flexWrap: 'wrap' }}>
                <OptionPill
                  label="Fijo, como un sueldo"
                  icon="briefcase"
                  selected={incomeType === 'fijo'}
                  onPress={() => setIncomeType('fijo')}
                />
                <OptionPill
                  label="Variable: freelance, comisiones"
                  icon="trending-up"
                  selected={incomeType === 'variable'}
                  onPress={() => setIncomeType('variable')}
                />
              </Row>
            </Card>
            <Card style={{ gap: spacing.md }}>
              <T style={{ fontWeight: '600' }}>¿Cada cuándo cobras?</T>
              <Row style={{ flexWrap: 'wrap' }}>
                <OptionPill
                  label="Cada quincena"
                  selected={periodType === 'quincenal'}
                  onPress={() => setPeriodType('quincenal')}
                />
                <OptionPill
                  label="Cada mes"
                  selected={periodType === 'mensual'}
                  onPress={() => setPeriodType('mensual')}
                />
              </Row>
              {periodType === 'mensual' ? (
                <DayPicker
                  label="¿Qué día empieza tu mes?"
                  value={monthDay}
                  onChange={setMonthDay}
                />
              ) : (
                <>
                  <DayPicker
                    label="Primera quincena empieza el día"
                    value={day1}
                    onChange={setDay1}
                  />
                  <DayPicker
                    label="Segunda quincena empieza el día"
                    value={day2}
                    onChange={setDay2}
                  />
                </>
              )}
              {day1 >= 29 || (periodType === 'quincenal' && day2 >= 29) ? (
                <T variant="caption">Si el día no existe en un mes, usamos el último día.</T>
              ) : null}
            </Card>
            <Card style={{ gap: spacing.md }}>
              <MoneyInput
                label={
                  incomeType === 'fijo'
                    ? `¿Cuánto recibes cada ${periodNoun}?`
                    : `¿Cuánto es lo mínimo que sueles recibir por ${periodNoun}?`
                }
                value={income}
                onChange={setIncome}
              />
              {incomeType === 'variable' ? (
                <T variant="caption">
                  Usamos este mínimo para calcular. Cuando registres lo que realmente te pagan y sea
                  más, usamos lo real.
                </T>
              ) : null}
            </Card>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <T variant="title">Tus gastos de siempre</T>
            <T variant="caption">
              Marca los que pagas y ajusta el monto. Puedes cambiarlos o agregar más en la pestaña
              Gastos.
            </T>
            <Card style={{ paddingVertical: 0 }}>
              {expenses.map((e, i) => (
                <View key={e.key}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
                    <Row style={{ justifyContent: 'space-between', minHeight: touch }}>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontWeight: '600' }}>{e.name}</T>
                        <T variant="caption">
                          {e.kind === 'variable'
                            ? `Presupuesto por ${periodNoun}`
                            : e.kind === 'recibo'
                              ? `Recibo ${FREQUENCY_LABELS[e.frequency ?? 'mensual'].toLowerCase()} · cambia cada vez`
                              : FREQUENCY_LABELS[e.frequency ?? 'mensual']}
                        </T>
                      </View>
                      <Switch
                        value={e.selected}
                        onValueChange={(v) => updateExpense(e.key, { selected: v })}
                        trackColor={{ true: colors.link, false: colors.inputBorder }}
                        accessibilityLabel={`Incluir ${e.name}`}
                      />
                    </Row>
                    {e.selected ? (
                      <Row gap={spacing.md}>
                        <View style={{ flex: 1 }}>
                          <MoneyInput
                            value={e.amount}
                            onChange={(v) => updateExpense(e.key, { amount: v ?? 0 })}
                            label={e.kind === 'recibo' ? 'Tu último recibo' : undefined}
                          />
                        </View>
                        {isScheduledKind(e.kind) ? (
                          <Pressable
                            onPress={() => setOpenDay((k) => (k === e.key ? null : e.key))}
                            accessibilityRole="button"
                            accessibilityLabel={`${e.name} vence el día ${e.dueDay}. Cambiar`}
                            accessibilityState={{ expanded: openDay === e.key }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              minHeight: 52,
                            }}
                          >
                            <T color={colors.link} style={{ fontWeight: '600' }}>
                              Día {e.dueDay}
                            </T>
                            <Icon
                              name={openDay === e.key ? 'chevron-up' : 'chevron-down'}
                              size={16}
                              color={colors.link}
                            />
                          </Pressable>
                        ) : null}
                      </Row>
                    ) : null}
                    {e.selected && isScheduledKind(e.kind) && openDay === e.key ? (
                      <DayPicker
                        label="Día en que vence"
                        value={e.dueDay}
                        onChange={(d) => updateExpense(e.key, { dueDay: d })}
                      />
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <T variant="title">¿Para qué quieres ahorrar?</T>
            <T variant="caption">
              Opcional. Una meta te ayuda a apartar poquito cada {periodNoun}.
            </T>
            <Field
              label="Nombre de la meta"
              placeholder="Fondo de emergencia, viaje, enganche…"
              value={goalName}
              onChangeText={setGoalName}
            />
            <MoneyInput
              label="¿Cuánto quieres juntar?"
              value={goalTarget}
              onChange={setGoalTarget}
            />
            <T variant="label">¿Para cuándo?</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {GOAL_MONTHS.map((m) => (
                <OptionPill
                  key={m}
                  label={m === 0 ? 'Sin fecha' : `En ${m} meses`}
                  selected={goalMonths === m}
                  onPress={() => setGoalMonths(m)}
                />
              ))}
            </Row>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <T variant="title">Protege tu información</T>
            <T variant="caption">
              Opcional. Crea un PIN de 4 a 6 números para abrir STABL. Se guarda solo en este
              teléfono.
            </T>
            <Field
              label="PIN"
              value={pin}
              onChangeText={(t) => setPinText(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
            />
            <Field
              label="Repite tu PIN"
              value={pin2}
              onChangeText={(t) => setPin2(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
            />
            {bioAvailable && isValidPin(pin) ? (
              <Row style={{ justifyContent: 'space-between' }}>
                <T>Desbloquear con huella o rostro</T>
                <Switch
                  value={bio}
                  onValueChange={setBio}
                  trackColor={{ true: colors.link, false: colors.inputBorder }}
                />
              </Row>
            ) : null}
          </>
        ) : null}

        {step === 5 ? (
          <>
            <T variant="title">¡Listo! Esto es lo que puedes gastar</T>
            {result ? (
              <>
                <SaldoCard
                  summary={result.summary}
                  periodEnd={result.end}
                  onPress={() => undefined}
                />
                <Card style={{ gap: spacing.sm }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T>Tengo</T>
                    <Money cents={result.summary.tengo} />
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T>Comprometido</T>
                    <Money cents={result.summary.comprometido} />
                  </Row>
                </Card>
                <T variant="caption">
                  Saldo libre = lo que tienes menos lo que ya está comprometido (pagos pendientes y
                  presupuestos). Es lo que puedes gastar con tranquilidad.
                </T>
              </>
            ) : (
              <T>Tu periodo está listo.</T>
            )}
            <Button title="Empezar" onPress={start} loading={busy} icon="arrow-forward" />
          </>
        ) : (
          <Button
            title={step === 4 ? 'Ver mi Saldo libre' : 'Continuar'}
            onPress={next}
            loading={busy}
          />
        )}
        {step === 3 || step === 4 ? (
          <Button
            title="Saltar"
            variant="ghost"
            onPress={() => {
              if (step === 3) {
                setGoalName('');
                setGoalTarget(null);
                setStep(4);
              } else {
                setPinText('');
                setPin2('');
                finish('').catch(() => undefined);
              }
            }}
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
