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
import { useLoans } from '@/features/loans/hooks';
import { useShared } from '@/features/shared/hooks';
import { useMoneySpoken, useMoneyText } from '@/features/privacy';
import { track } from '@/lib/analytics';
import { useHasFeature } from '@/lib/plan';
import {
  budgetTone,
  buildUpcoming,
  dayOfWeek,
  diffDays,
  formatRange,
  formatShortDate,
  goalBalance,
  needsNudge,
  paidLabel,
  percentUsed,
  periodLength,
  projectRunOut,
  suggestWithdrawal,
  todayIn,
  type CardDue,
} from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';
import { GuideTarget, useGuide } from '@/features/guides/GuideProvider';

export default function Inicio() {
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const loans = useLoans();
  const shared = useShared();
  // "Te deben" y "Debes": préstamos + grupos compartidos
  const owedToMe = loans.teDeben + shared.teDeben;
  const iOwe = loans.debes + shared.debes;
  const money = useMoneyText();
  const spoken = useMoneySpoken();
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
  const canProject = useHasFeature('proyeccion');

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

  useGuide('inicio', !!cs.summary && !!cs.period);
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

  // Pagos de tarjeta junto con los demás, por fecha
  type HomeRow = (typeof derived.upcoming)[number] | { kind: 'card'; date: string; due: CardDue };
  const upcomingRows: HomeRow[] = [
    ...derived.upcoming,
    ...cs.cardDues.map((due) => ({ kind: 'card' as const, date: due.dueDate, due })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  // Proyección (Pro): ¿a este ritmo se acaba el dinero antes de cobrar?
  const runOut = canProject && cs.input ? projectRunOut(cs.input) : null;

  // Un solo aviso a la vez, el más útil primero, para no empujar los pagos hacia abajo
  let notice: ReactNode = null;
  if (runOut && !withdrawal) {
    notice = (
      <Banner
        tone="warning"
        icon="trending-down"
        title={`A este ritmo te quedas sin dinero el día ${runOut.day}`}
        body={`Gastas unos ${money(runOut.perDay)} al día fuera de tus pagos.`}
      />
    );
  } else if (withdrawal) {
    notice = (
      <Banner
        tone="warning"
        icon="swap-horizontal"
        title={`Puedes tomar ${money(withdrawal.amount)} de "${withdrawal.name}"`}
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
        title="¿Registramos tus gastos?"
        action={<Button title="Registrar gasto" small onPress={() => router.push('/agregar')} />}
      />
    );
  }

  return (
    <Screen
      contentStyle={{ gap: spacing.lg }}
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
            <T variant="subtitle" color={colors.headerText} numberOfLines={2}>
              Hola{profile.display_name ? `, ${profile.display_name}` : ''}
            </T>
            <T variant="caption" color={colors.headerText}>
              {noun} {formatRange(period.start_date, period.end_date)}
            </T>
          </View>
          <IconButton
            icon="calculator-outline"
            size={26}
            label="¿Me alcanza?"
            color={colors.headerText}
            onPress={() => router.push('/me-alcanza')}
          />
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
      <GuideTarget id="inicio.saldo">
        <SaldoCard
          summary={summary}
          periodEnd={period.end_date}
          footer={
            <GuideTarget id="inicio.cuenta">
              <Pressable
                onPress={() => router.push('/por-pagar')}
                accessibilityRole="button"
                accessibilityLabel={`En tu cuenta ${spoken(summary.tengo)}. Por pagar ${spoken(summary.comprometido)}`}
                accessibilityHint="Muestra qué falta pagar"
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Row gap={spacing.lg} style={{ alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="label" numberOfLines={2}>
                      En tu cuenta
                    </T>
                    <Money cents={summary.tengo} size={fontSize.lg} weight="700" showIcon fit />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="label" numberOfLines={2}>
                      Por pagar
                    </T>
                    <Row gap={4}>
                      <Money
                        cents={-summary.comprometido}
                        size={fontSize.lg}
                        weight="700"
                        fit
                        style={summary.comprometido > 0 ? { color: colors.owed } : undefined}
                      />
                      <Icon name="chevron-forward" size={18} color={colors.textMuted} />
                    </Row>
                  </View>
                </Row>
              </Pressable>
            </GuideTarget>
          }
        >
          <View
            accessible
            accessibilityLabel={`Día ${elapsed} de ${total} del periodo`}
            accessibilityRole="progressbar"
            style={{ gap: 6 }}
          >
            <T variant="caption">
              Día {elapsed} de {total}
            </T>
            <ProgressBar percent={(elapsed * 100) / total} height={6} />
          </View>
        </SaldoCard>
      </GuideTarget>

      {payError ? (
        <Banner
          tone="warning"
          icon="alert-circle"
          title="No se pudo guardar. Revisa tu conexión."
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
        {upcomingRows.length === 0 ? (
          <EmptyState icon="checkmark-done" title="Todo pagado" />
        ) : (
          upcomingRows.map((row, i) => (
            <View
              key={
                row.kind === 'group'
                  ? `g-${row.groupId}`
                  : row.kind === 'card'
                    ? `c-${row.due.cardId}-${row.due.cutDate}`
                    : row.item.id
              }
            >
              {i > 0 ? <Divider /> : null}
              {row.kind === 'card' ? (
                <PaymentRow
                  title={row.due.cardName}
                  subtitle={`Tarjeta · ${formatShortDate(row.due.dueDate)}`}
                  amount={row.due.amount}
                  date={row.due.dueDate}
                  today={today}
                  left={<CategoryIcon icon="card" color={colors.primary} />}
                  chevron
                  onPress={() =>
                    router.push({
                      pathname: '/tarjetas/pagar',
                      params: { id: row.due.cardId, cut: row.due.cutDate },
                    })
                  }
                />
              ) : row.kind === 'single' ? (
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
                      approx={isBill(tx)}
                      onPress={() => router.push({ pathname: '/pago/[id]', params: { id: tx.id } })}
                      onSwipePaid={() => pay(tx.id, 'swipe')}
                    />
                  );
                })()
              ) : (
                <PaymentRow
                  title={row.name}
                  subtitle={`${row.pendingCount} ${row.pendingCount === 1 ? 'pago' : 'pagos'} · ${formatShortDate(row.date)}`}
                  amount={row.total}
                  date={row.date}
                  today={today}
                  left={<CategoryIcon icon="albums" color={colors.primary} />}
                  chevron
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
              const pct = percentUsed(v.spent, v.budget);
              // Ámbar al 80%, rojo suave al 100%; siempre con texto (el color no es la única señal)
              const tone = budgetTone(pct);
              const barColor =
                tone === 'danger'
                  ? colors.owed
                  : tone === 'warning'
                    ? colors.warning
                    : colors.primary;
              const textColor =
                tone === 'danger'
                  ? colors.owed
                  : tone === 'warning'
                    ? colors.warning
                    : colors.textMuted;
              const label = over
                ? `Te pasaste por ${money(v.overBy)}`
                : tone === 'danger'
                  ? 'Ya usaste todo'
                  : tone === 'warning'
                    ? `Llevas ${pct}% · quedan ${money(v.remaining)}`
                    : `Quedan ${money(v.remaining)}`;
              return (
                <View key={v.templateId} style={{ gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T style={{ fontWeight: '600', flexShrink: 1 }}>{v.name}</T>
                    <Row gap={4} style={{ flexShrink: 1 }}>
                      {tone !== 'normal' ? (
                        <Icon
                          name={tone === 'danger' ? 'alert-circle' : 'warning-outline'}
                          size={18}
                          color={textColor}
                        />
                      ) : null}
                      <T variant="caption" color={textColor} style={{ flexShrink: 1 }}>
                        {label}
                      </T>
                    </Row>
                  </Row>
                  <ProgressBar percent={pct} color={barColor} />
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {owedToMe > 0 || iOwe > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          <Pressable
            onPress={() =>
              router.push(loans.teDeben + loans.debes === 0 ? '/compartidos' : '/prestamos')
            }
            accessibilityRole="button"
            accessibilityLabel="Te deben y debes"
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Icon name="people-outline" size={22} color={colors.link} />
            <View
              style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg }}
            >
              {owedToMe > 0 ? (
                <Row gap={4}>
                  <T color={colors.textMuted}>Te deben</T>
                  <Money cents={owedToMe} weight="700" />
                </Row>
              ) : null}
              {iOwe > 0 ? (
                <Row gap={4}>
                  <T color={colors.textMuted}>Debes</T>
                  <Money cents={iOwe} weight="700" />
                </Row>
              ) : null}
            </View>
            <Icon name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </Card>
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
              Pagados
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
