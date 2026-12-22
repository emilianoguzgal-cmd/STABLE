import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Celebration } from '@/components/Celebration';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Card, Chip, OptionPill, Row, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import {
  discardPending,
  finishClosing,
  loadClosingState,
  passToNext,
  type CarryoverChoice,
} from '@/features/closing/service';
import type { TransactionRow } from '@/features/data/mappers';
import { useCategories, useGoals, useProfile, useTemplates } from '@/features/data/queries';
import { track } from '@/lib/analytics';
import {
  celebrationsForClose,
  formatRange,
  formatShortDate,
  type Celebration as C,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

export default function CierreScreen() {
  const router = useRouter();
  const userId = useUserId();
  const qc = useQueryClient();
  const profile = useProfile();
  const categories = useCategories();
  const templates = useTemplates();
  const goals = useGoals();
  const state = useQuery({
    queryKey: ['closingState'],
    enabled: !!profile.data,
    queryFn: () => (profile.data ? loadClosingState(profile.data) : null),
    staleTime: 0,
  });

  const [handled, setHandled] = useState<Record<string, 'pasado' | 'descartado'>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [surcharge, setSurcharge] = useState<Cents | null>(null);
  const [hadSurcharge, setHadSurcharge] = useState(false);
  const [choice, setChoice] = useState<CarryoverChoice | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState<C[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.isLoading || !categories.data || !templates.data || !goals.data) return <LoadState />;

  const s = state.data;
  if (!s) {
    return (
      <Screen>
        <T variant="title">Todo al día</T>
        <T>No hay periodos por cerrar.</T>
        <Button title="Ir a Inicio" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const recargosId = categories.data.find((c) => c.slug === 'recargos')?.id ?? null;
  const label = (t: TransactionRow) =>
    templates.data.find((x) => x.id === t.template_id)?.name ??
    t.note ??
    categories.data.find((c) => c.id === t.category_id)?.name ??
    'Pago';
  const remaining = s.pending.filter((p) => !handled[p.id]);
  const activeGoals = goals.data.filter((g) => !g.is_archived);
  const first = s.oldPeriods[0];
  const last = s.oldPeriods[s.oldPeriods.length - 1];

  const doPass = async (t: TransactionRow, withSurcharge: boolean) => {
    setBusy(true);
    try {
      await passToNext({
        userId,
        tx: t,
        current: s.current,
        surcharge: withSurcharge ? (surcharge ?? 0) : 0,
        surchargeCategoryId: recargosId,
        label: label(t),
      });
      setHandled((h) => ({ ...h, [t.id]: 'pasado' }));
      setAsking(null);
      setSurcharge(null);
    } catch {
      setError('No pudimos mover el pago. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const doDiscard = async (t: TransactionRow) => {
    setBusy(true);
    try {
      await discardPending(t.id);
      setHandled((h) => ({ ...h, [t.id]: 'descartado' }));
    } catch {
      setError('No pudimos descartar el pago.');
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    const c: CarryoverChoice = s.carryover > 0 ? (choice ?? 'nada') : 'nada';
    if (c === 'meta' && !goalId) {
      setError('Elige una meta.');
      return;
    }
    setBusy(true);
    try {
      const res = await finishClosing({ userId, state: s, choice: c, goalId });
      if (res.applied) {
        const values = Object.values(handled);
        track('period_closed', {
          periods: s.oldPeriods.length,
          pending_moved: values.filter((v) => v === 'pasado').length,
          pending_discarded: values.filter((v) => v === 'descartado').length,
          carryover_choice: c,
          had_carryover: s.carryover > 0,
        });
      }
      await qc.invalidateQueries();
      const kinds = res.applied
        ? celebrationsForClose({ carryover: s.carryover, closedBefore: s.closedBefore })
        : [];
      if (kinds.length > 0) setCelebrate(kinds);
      else router.replace('/');
    } catch {
      setError('No pudimos cerrar el periodo. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <Screen>
      {celebrate ? (
        <Celebration
          kinds={celebrate}
          amount={s.carryover}
          onClose={() => {
            setCelebrate(null);
            router.replace('/');
          }}
        />
      ) : null}
      <T variant="title">Cerramos tu periodo</T>
      {first && last ? (
        <T variant="caption">
          {s.oldPeriods.length === 1
            ? formatRange(first.start_date, first.end_date)
            : `${s.oldPeriods.length} periodos: ${formatRange(first.start_date, last.end_date)}`}
        </T>
      ) : null}
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}

      {s.pending.length > 0 ? (
        <>
          <T variant="subtitle">Quedaron pagos pendientes</T>
          {s.pending.map((t) => {
            const h = handled[t.id];
            return (
              <Card key={t.id} style={{ gap: spacing.sm }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '700' }}>{label(t)}</T>
                    <T variant="caption">Vencía el {formatShortDate(t.date)}</T>
                  </View>
                  <Money cents={t.amount} />
                </Row>
                {h ? (
                  <Chip
                    label={h === 'pasado' ? 'Pasado al periodo nuevo' : 'Descartado'}
                    tone={h === 'pasado' ? 'primary' : 'neutral'}
                    icon={h === 'pasado' ? 'arrow-forward' : 'close'}
                  />
                ) : asking === t.id ? (
                  <View style={{ gap: spacing.sm }}>
                    {!hadSurcharge ? (
                      <>
                        <T>¿Te cobraron recargo?</T>
                        <Row>
                          <Button
                            title="No"
                            variant="secondary"
                            small
                            style={{ flex: 1 }}
                            onPress={() => doPass(t, false)}
                            loading={busy}
                          />
                          <Button
                            title="Sí"
                            small
                            style={{ flex: 1 }}
                            onPress={() => setHadSurcharge(true)}
                          />
                        </Row>
                      </>
                    ) : (
                      <>
                        <MoneyInput
                          label="Recargo"
                          value={surcharge}
                          onChange={setSurcharge}
                          autoFocus
                        />
                        <Button
                          title="Guardar"
                          small
                          disabled={!surcharge}
                          onPress={() => doPass(t, true)}
                          loading={busy}
                        />
                      </>
                    )}
                  </View>
                ) : (
                  <Row>
                    <Button
                      title="Pasar al siguiente"
                      small
                      icon="arrow-forward"
                      style={{ flex: 1 }}
                      onPress={() => {
                        setAsking(t.id);
                        setSurcharge(null);
                      }}
                    />
                    <Button
                      title="Descartar"
                      small
                      variant="secondary"
                      style={{ flex: 1 }}
                      onPress={() => doDiscard(t)}
                      disabled={busy}
                    />
                  </Row>
                )}
              </Card>
            );
          })}
        </>
      ) : null}

      {remaining.length === 0 ? (
        <>
          {s.carryover > 0 ? (
            <Card style={{ gap: spacing.md }}>
              <T variant="subtitle">Lo que te sobró</T>
              <Money cents={s.carryover} size={32} weight="800" tone="auto" signed />
              <T variant="caption">¿Qué hacemos con él?</T>
              <Row style={{ flexWrap: 'wrap' }}>
                <OptionPill
                  label="Sumar a este periodo"
                  icon="add-circle"
                  selected={choice === 'sumar'}
                  onPress={() => setChoice('sumar')}
                />
                {activeGoals.length > 0 ? (
                  <OptionPill
                    label="Mandar a una meta"
                    icon="flag"
                    selected={choice === 'meta'}
                    onPress={() => setChoice('meta')}
                  />
                ) : null}
                <OptionPill
                  label="Nada"
                  selected={choice === 'nada'}
                  onPress={() => setChoice('nada')}
                />
              </Row>
              {choice === 'meta' ? (
                <Row style={{ flexWrap: 'wrap' }}>
                  {activeGoals.map((g) => (
                    <OptionPill
                      key={g.id}
                      label={g.name}
                      selected={goalId === g.id}
                      onPress={() => setGoalId(g.id)}
                    />
                  ))}
                </Row>
              ) : null}
              {choice === 'nada' ? (
                <T variant="caption">
                  No lo sumamos. Úsalo si ya lo gastaste o lo tienes en otro lado.
                </T>
              ) : null}
            </Card>
          ) : (
            <Banner tone="neutral" icon="leaf" title="Este periodo quedó justo" />
          )}
          <Button
            title="Empezar el periodo nuevo"
            icon="checkmark"
            onPress={finish}
            loading={busy}
            disabled={s.carryover > 0 && choice === null}
          />
        </>
      ) : null}
    </Screen>
  );
}
