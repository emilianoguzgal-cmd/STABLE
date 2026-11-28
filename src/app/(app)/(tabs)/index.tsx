import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Money } from '@/components/Money';
import { PaymentRow } from '@/components/PaymentRow';
import { SaldoCard } from '@/components/SaldoCard';
import {
  Banner,
  Button,
  Card,
  CategoryIcon,
  Chip,
  Divider,
  EmptyState,
  Icon,
  ListItem,
  Loading,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { categoryOf, txLabel } from '@/features/data/labels';
import { toFinanceTemplate, toFinanceTx, toGoalMovement } from '@/features/data/mappers';
import {
  useCategories,
  useGoalMovements,
  useGoals,
  useGroups,
  useRecentTransactions,
  useTemplates,
} from '@/features/data/queries';
import { markPaid } from '@/features/data/txMutations';
import { useCurrentSummary } from '@/features/data/useSummary';
import { usePrivacy } from '@/features/privacy';
import { track } from '@/lib/analytics';
import {
  buildUpcoming,
  dayOfWeek,
  diffDays,
  formatRange,
  formatShortDate,
  goalBalance,
  needsNudge,
  periodLength,
  suggestWithdrawal,
  todayIn,
} from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { fontSize, spacing, useTheme } from '@/theme';

export default function Inicio() {
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const templates = useTemplates();
  const categories = useCategories();
  const groups = useGroups();
  const goals = useGoals();
  const movements = useGoalMovements();
  const recent = useRecentTransactions();
  const { hidden } = usePrivacy();
  const [showPaid, setShowPaid] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const derived = useMemo(() => {
    if (!cs.summary || !cs.period || !templates.data || !groups.data) return null;
    const pending = cs.transactions.filter((t) => t.type === 'gasto' && t.status === 'pendiente');
    const upcoming = buildUpcoming(
      pending.map(toFinanceTx),
      templates.data.map(toFinanceTemplate),
      groups.data,
    );
    const paidFixed = cs.transactions.filter(
      (t) =>
        t.type === 'gasto' &&
        t.status === 'pagado' &&
        t.template_id &&
        templates.data.find((x) => x.id === t.template_id)?.kind === 'fijo',
    );
    return { pending, upcoming, paidFixed };
  }, [cs.summary, cs.period, cs.transactions, templates.data, groups.data]);

  if (cs.loading && !cs.summary) return <Loading />;
  if (!cs.summary || !cs.period || !cs.profile || !derived || !categories.data || !templates.data) {
    return (
      <Screen>
        <EmptyState
          icon="cloud-offline"
          title="Preparando tu periodo…"
          body="Si tarda, revisa tu conexión."
        />
      </Screen>
    );
  }

  const { summary, period, profile, today } = cs;
  const total = periodLength({ start: period.start_date, end: period.end_date });
  const elapsed = Math.min(total, diffDays(period.start_date, today) + 1);
  const noun = profile.period_type === 'quincenal' ? 'Quincena' : 'Mes';

  // Mensaje amable si no ha registrado nada a mano en 5 días
  const manual = (recent.data ?? []).filter((t) => !t.dedupe_key);
  const lastActivity = manual[0] ? todayIn(profile.timezone, new Date(manual[0].created_at)) : null;
  const nudge = needsNudge(lastActivity, today);

  // Sugerir retiro de metas si el Saldo libre es negativo
  const goalBalances = (goals.data ?? [])
    .filter((g) => !g.is_archived)
    .map((g) => ({
      goalId: g.id,
      name: g.name,
      balance: goalBalance((movements.data ?? []).map(toGoalMovement), g.id),
    }));
  const withdrawal = suggestWithdrawal(summary.saldoLibre, goalBalances);

  const pay = async (id: string, source: 'swipe' | 'grupo') => {
    const tx = cs.transactions.find((t) => t.id === id);
    if (!tx) return;
    await markPaid(tx);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    track('payment_marked_paid', { source, autopay: false });
    await qc.invalidateQueries({ queryKey: ['transactions'] });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T variant="title">Hola{profile.display_name ? `, ${profile.display_name}` : ''}</T>
          <T variant="caption">
            {noun} {formatRange(period.start_date, period.end_date)}
          </T>
        </View>
        <Pressable
          onPress={() => router.push('/suscripciones')}
          accessibilityRole="button"
          accessibilityLabel="Suscripciones"
          hitSlop={10}
        >
          <Icon name="play-circle-outline" size={26} />
        </Pressable>
      </Row>

      {nudge ? (
        <Banner
          tone="primary"
          icon="cafe"
          title="¿Retomamos?"
          body="Captura solo lo grande. Con eso ya sabemos cómo vas."
          action={
            <Button title="Registrar un gasto" small onPress={() => router.push('/agregar')} />
          }
        />
      ) : null}

      <SaldoCard summary={summary} periodEnd={period.end_date} />

      {dayOfWeek(today) === 0 || dayOfWeek(today) === 1 ? (
        <Card
          onPress={() =>
            router.push({ pathname: '/revision-semanal', params: { source: 'inicio' } })
          }
          accessibilityLabel="Abrir revisión semanal"
        >
          <Row>
            <Icon name="sparkles" color={colors.primary} />
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '700' }}>Tu revisión semanal</T>
              <T variant="caption">1 minuto para ver cómo te fue y qué viene.</T>
            </View>
            <Icon name="chevron-forward" color={colors.textMuted} />
          </Row>
        </Card>
      ) : null}

      {withdrawal ? (
        <Banner
          tone="warning"
          icon="swap-horizontal"
          title={`Puedes tomar ${formatMoney(withdrawal.amount)} de "${withdrawal.name}"`}
          body="Para cubrir lo que falta sin estrés. Siempre puedes volver a apartarlo."
          action={
            <Button
              title="Ver meta"
              small
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: '/meta/[id]',
                  params: { id: withdrawal.goalId, retirar: String(withdrawal.amount) },
                })
              }
            />
          }
        />
      ) : null}

      <Row style={{ gap: spacing.md }}>
        <Card
          style={{ flex: 1, gap: 4 }}
          onPress={() => router.push('/ajuste-saldo')}
          accessibilityLabel="Tengo. Toca para ajustar tu saldo"
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="label">Tengo</T>
            <Icon name="create-outline" size={16} color={colors.textMuted} />
          </Row>
          <Money cents={summary.tengo} size={fontSize.xl} weight="800" showIcon />
          {summary.usesIncomeEstimate ? <T variant="caption">Con tu ingreso mínimo</T> : null}
        </Card>
        <Card style={{ flex: 1, gap: 4 }}>
          <T variant="label">Comprometido</T>
          <Money cents={summary.comprometido} size={fontSize.xl} weight="800" />
          <T variant="caption">Pagos y presupuestos</T>
        </Card>
      </Row>

      <View style={{ gap: 6 }}>
        <ProgressBar percent={(elapsed * 100) / total} color={colors.textMuted} height={6} />
        <T variant="caption">
          Día {elapsed} de {total} ·{' '}
          {summary.daysLeft === 1 ? 'último día' : `faltan ${summary.daysLeft} días`}
        </T>
      </View>

      <SectionTitle>Próximos pagos</SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {derived.upcoming.length === 0 ? (
          <EmptyState
            icon="checkmark-done"
            title="Todo pagado"
            body="No tienes pagos pendientes en este periodo."
          />
        ) : (
          derived.upcoming.map((row, i) => (
            <View key={row.kind === 'group' ? `g-${row.groupId}` : row.item.id}>
              {i > 0 ? <Divider /> : null}
              {row.kind === 'single' ? (
                (() => {
                  const tx = cs.transactions.find((t) => t.id === row.item.id);
                  if (!tx) return null;
                  const cat = categoryOf(tx, categories.data);
                  return (
                    <PaymentRow
                      title={txLabel(tx, templates.data, categories.data)}
                      amount={tx.amount}
                      date={tx.date}
                      today={today}
                      left={cat ? <CategoryIcon icon={cat.icon} color={cat.color} /> : undefined}
                      onPress={() => router.push({ pathname: '/pago/[id]', params: { id: tx.id } })}
                      onSwipePaid={() => pay(tx.id, 'swipe')}
                    />
                  );
                })()
              ) : (
                <PaymentRow
                  title={row.name}
                  subtitle={`${row.pendingCount} ${row.pendingCount === 1 ? 'pago falta' : 'pagos faltan'} · ${formatShortDate(row.date)}`}
                  amount={row.total}
                  date={row.date}
                  today={today}
                  left={<CategoryIcon icon="albums" color={colors.primary} />}
                  onPress={() =>
                    router.push({ pathname: '/grupo/[id]', params: { id: row.groupId } })
                  }
                />
              )}
            </View>
          ))
        )}
      </Card>
      {derived.upcoming.some((r) => r.kind === 'single') ? (
        <T variant="caption">Desliza un pago a la derecha para marcarlo como pagado.</T>
      ) : null}

      {summary.variables.length > 0 ? (
        <>
          <SectionTitle>Presupuestos</SectionTitle>
          <Card style={{ gap: spacing.lg }}>
            {summary.variables.map((v) => {
              const over = v.overBy > 0;
              const tone = over ? colors.danger : v.percent >= 80 ? colors.warning : colors.primary;
              return (
                <View key={v.templateId} style={{ gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T style={{ fontWeight: '600' }}>{v.name}</T>
                    <Row gap={4}>
                      {over ? <Icon name="alert-circle" size={14} color={colors.danger} /> : null}
                      <Money cents={v.spent} size={fontSize.sm} />
                      <T variant="caption">de</T>
                      <Money cents={v.budget} size={fontSize.sm} tone="muted" />
                    </Row>
                  </Row>
                  <ProgressBar percent={v.percent} color={tone} />
                  <T variant="caption">
                    {over
                      ? `Te pasaste por ${formatMoney(v.overBy)}`
                      : `Quedan ${formatMoney(v.remaining)}`}
                  </T>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {derived.paidFixed.length > 0 ? (
        <>
          <Pressable
            onPress={() => setShowPaid((s) => !s)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showPaid }}
          >
            <SectionTitle
              right={
                <Icon
                  name={showPaid ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.textMuted}
                />
              }
            >
              Pagados ({derived.paidFixed.length})
            </SectionTitle>
          </Pressable>
          {showPaid ? (
            <Card style={{ paddingVertical: 0 }}>
              {derived.paidFixed.map((t, i) => (
                <View key={t.id}>
                  {i > 0 ? <Divider /> : null}
                  <ListItem
                    title={txLabel(t, templates.data, categories.data)}
                    subtitle={formatShortDate(t.date)}
                    left={<Icon name="checkmark-circle" color={colors.positive} />}
                    right={<Money cents={t.amount} tone="muted" />}
                    onPress={() => router.push({ pathname: '/pago/[id]', params: { id: t.id } })}
                  />
                </View>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {summary.carryover > 0 ? (
        <Row>
          <Chip
            label={
              hidden
                ? 'Incluye sobrante del periodo anterior'
                : `Incluye sobrante de ${formatMoney(summary.carryover)}`
            }
            tone="positive"
            icon="add"
          />
        </Row>
      ) : null}
    </Screen>
  );
}
