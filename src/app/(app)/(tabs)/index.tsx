import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Logo } from '@/components/Logo';
import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { PaymentRow } from '@/components/PaymentRow';
import { SaldoCard } from '@/components/SaldoCard';
import {
  Banner,
  Button,
  Card,
  CategoryIcon,
  Divider,
  EmptyState,
  Icon,
  IconButton,
  ListItem,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { categoryOf, txLabel } from '@/features/data/labels';
import {
  toFinanceTemplate,
  toFinanceTx,
  toGoalMovement,
  type TransactionRow,
} from '@/features/data/mappers';
import {
  useCategories,
  useGoalMovements,
  useGoals,
  useGroups,
  useProfile,
  useRecentTransactions,
  useTemplates,
} from '@/features/data/queries';
import { syncPeriods } from '@/features/data/sync';
import { markPaid, revertToPending } from '@/features/data/txMutations';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import {
  buildUpcoming,
  dayOfWeek,
  diffDays,
  formatRange,
  formatShortDate,
  goalBalance,
  needsNudge,
  paidLabel,
  periodLength,
  suggestWithdrawal,
  todayIn,
} from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

export default function Inicio() {
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const money = useMoneyText();
  const templates = useTemplates();
  const categories = useCategories();
  const groups = useGroups();
  const goals = useGoals();
  const movements = useGoalMovements();
  const recent = useRecentTransactions();
  const profileQuery = useProfile();
  const [showPaid, setShowPaid] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastPaid, setLastPaid] = useState<TransactionRow | null>(null);
  const [payError, setPayError] = useState(false);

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
        templates.data.find((x) => x.id === t.template_id)?.kind !== 'variable',
    );
    return { pending, upcoming, paidFixed };
  }, [cs.summary, cs.period, cs.transactions, templates.data, groups.data]);

  if (cs.loading && !cs.summary) return <LoadState />;
  if (!cs.summary || !cs.period || !cs.profile || !derived || !categories.data || !templates.data) {
    const p = cs.profile ?? profileQuery.data;
    return <LoadState onRetry={p ? () => syncPeriods(p) : undefined} />;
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

  const isBill = (tx: TransactionRow) =>
    !!tx.template_id && templates.data.find((x) => x.id === tx.template_id)?.kind === 'recibo';

  const pay = async (id: string, source: 'swipe' | 'grupo') => {
    const tx = cs.transactions.find((t) => t.id === id);
    if (!tx) return;
    // Recibo variable (luz, agua, gas): primero se confirma el monto real
    if (isBill(tx)) {
      router.push({ pathname: '/recibo/[id]', params: { id: tx.id } });
      return;
    }
    setPayError(false);
    try {
      await markPaid(tx);
    } catch {
      setPayError(true);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    track('payment_marked_paid', { source, autopay: false });
    setLastPaid(tx);
    await qc.invalidateQueries({ queryKey: ['transactions'] });
  };

  const undoPay = async () => {
    if (!lastPaid) return;
    try {
      await revertToPending(lastPaid);
      setLastPaid(null);
      await qc.invalidateQueries({ queryKey: ['transactions'] });
    } catch {
      setPayError(true);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  };

  const showWeekly = dayOfWeek(today) === 0 || dayOfWeek(today) === 1;

  // Un solo aviso a la vez, el más útil primero, para no empujar los pagos hacia abajo
  let notice: ReactNode = null;
  if (withdrawal) {
    notice = (
      <Banner
        tone="warning"
        icon="swap-horizontal"
        title={`Puedes tomar ${money(withdrawal.amount)} de "${withdrawal.name}"`}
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
    );
  } else if (showWeekly) {
    notice = (
      <Card
        onPress={() => router.push({ pathname: '/revision-semanal', params: { source: 'inicio' } })}
        accessibilityLabel="Abrir revisión semanal"
      >
        <Row gap={spacing.md}>
          <Icon name="calendar-outline" color={colors.link} size={24} />
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>Tu revisión semanal</T>
            <T variant="caption">1 minuto para ver cómo te fue y qué viene.</T>
          </View>
          <Icon name="chevron-forward" color={colors.textMuted} />
        </Row>
      </Card>
    );
  } else if (nudge) {
    notice = (
      <Banner
        tone="primary"
        icon="cafe"
        title="¿Retomamos?"
        body="Captura solo lo grande. Con eso ya sabemos cómo vas."
        action={<Button title="Registrar un gasto" small onPress={() => router.push('/agregar')} />}
      />
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.headerText}
        />
      }
      header={
        <Row gap={spacing.md} style={{ paddingVertical: spacing.sm }}>
          <Logo size={44} withBackground={false} color={colors.logo} />
          <View style={{ flex: 1 }}>
            <T variant="subtitle" color={colors.headerText} numberOfLines={1}>
              Hola{profile.display_name ? `, ${profile.display_name}` : ''}
            </T>
            <T variant="caption" color={colors.headerText}>
              {noun} {formatRange(period.start_date, period.end_date)}
            </T>
          </View>
          <IconButton
            icon="person-circle-outline"
            size={30}
            label="Ajustes y perfil"
            color={colors.headerText}
            onPress={() => router.push('/ajustes')}
          />
        </Row>
      }
    >
      <SaldoCard summary={summary} periodEnd={period.end_date}>
        <View style={{ gap: 6 }}>
          <ProgressBar percent={(elapsed * 100) / total} />
          <T variant="caption">
            Día {elapsed} de {total} ·{' '}
            {summary.daysLeft === 1 ? 'último día' : `faltan ${summary.daysLeft} días`}
          </T>
        </View>
        <Divider />
        <Row gap={spacing.lg} style={{ alignItems: 'flex-start' }}>
          <Pressable
            onPress={() => router.push('/ajuste-saldo')}
            accessibilityRole="button"
            accessibilityLabel="Tengo. Toca para ajustar tu saldo"
            hitSlop={8}
            style={({ pressed }) => ({ flex: 1, minHeight: 48, opacity: pressed ? 0.6 : 1 })}
          >
            <Row gap={6}>
              <T variant="label">Tengo</T>
              <Icon name="pencil" size={15} color={colors.link} />
            </Row>
            <Money cents={summary.tengo} size={fontSize.lg} weight="700" showIcon fit />
            {summary.usesIncomeEstimate ? <T variant="caption">Con tu ingreso mínimo</T> : null}
          </Pressable>
          <View style={{ flex: 1 }}>
            <T variant="label">Comprometido</T>
            <Money cents={summary.comprometido} size={fontSize.lg} weight="700" fit />
          </View>
        </Row>
        {summary.carryover > 0 ? (
          <T variant="caption">Incluye {money(summary.carryover)} que te sobraron antes</T>
        ) : null}
      </SaldoCard>

      {payError ? (
        <Banner
          tone="warning"
          icon="alert-circle"
          title="No pudimos guardar el cambio. Revisa tu conexión e intenta de nuevo."
        />
      ) : null}
      {lastPaid ? (
        <Banner
          tone="positive"
          icon="checkmark-circle"
          title={`Pagaste ${txLabel(lastPaid, templates.data, categories.data)}`}
          action={
            <Row>
              <Button title="Deshacer" small variant="secondary" onPress={undoPay} />
              <Button title="Cerrar" small variant="ghost" onPress={() => setLastPaid(null)} />
            </Row>
          }
        />
      ) : null}
      {notice}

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
                      extra={isBill(tx) ? <T variant="caption">estimado</T> : undefined}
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
      {summary.variables.length > 0 ? (
        <>
          <SectionTitle>Presupuestos</SectionTitle>
          <Card style={{ gap: spacing.lg }}>
            {summary.variables.map((v) => {
              const over = v.overBy > 0;
              const tone = over || v.percent >= 80 ? colors.warning : colors.primary;
              return (
                <View key={v.templateId} style={{ gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T style={{ fontWeight: '600' }}>{v.name}</T>
                    <Row gap={4}>
                      {over ? <Icon name="alert-circle" size={18} color={colors.warning} /> : null}
                      <Money cents={v.spent} size={fontSize.sm} />
                      <T variant="caption">de</T>
                      <Money cents={v.budget} size={fontSize.sm} tone="muted" />
                    </Row>
                  </Row>
                  <ProgressBar percent={v.percent} color={tone} />
                  <T variant="caption">
                    {over ? `Te pasaste por ${money(v.overBy)}` : `Quedan ${money(v.remaining)}`}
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
                    subtitle={
                      paidLabel(
                        {
                          date: t.date,
                          paidOn: t.paid_at ? todayIn(profile.timezone, new Date(t.paid_at)) : null,
                        },
                        { start: period.start_date, end: period.end_date },
                      ).label
                    }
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
    </Screen>
  );
}
