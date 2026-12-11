import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Card,
  CategoryIcon,
  Chip,
  Divider,
  EmptyState,
  Icon,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  Segmented,
  T,
} from '@/components/ui';
import { categoryOf, txLabel } from '@/features/data/labels';
import { periodConfigOf, toFinanceTx, toGoalMovement } from '@/features/data/mappers';
import {
  useCategories,
  useGoalMovements,
  useGoals,
  usePeriods,
  usePeriodTransactions,
  useProfile,
  useTemplates,
} from '@/features/data/queries';
import { usePrivacy } from '@/features/privacy';
import {
  buildInsights,
  dailyTotals,
  dayOfWeek,
  displayStatus,
  formatRange,
  formatShortDate,
  goalBalance,
  parseISODate,
  periodNoun,
  periodReport,
  todayIn,
  totalOf,
  type Insight,
} from '@/lib/finance';
import { formatCompact } from '@/lib/money';
import { fontSize, radius, spacing, useTheme } from '@/theme';

type View_ = 'calendario' | 'resumen' | 'movimientos';

const INSIGHT_ICON: Record<Insight['kind'], 'trending-up' | 'alert-circle' | 'time' | 'flag'> = {
  subida: 'trending-up',
  recargos: 'alert-circle',
  vencidos: 'time',
  metas: 'flag',
};

export default function Historial() {
  const router = useRouter();
  const { colors } = useTheme();
  const { hidden } = usePrivacy();
  const profile = useProfile();
  const periods = usePeriods();
  const categories = useCategories();
  const templates = useTemplates();
  const goals = useGoals();
  const movements = useGoalMovements();
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View_>('resumen');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const list = useMemo(() => {
    const today = todayIn(profile.data?.timezone);
    return (periods.data ?? []).filter((p) => p.start_date <= today);
  }, [periods.data, profile.data?.timezone]);
  const period = list[index];
  const previous = list[index + 1];
  const txs = usePeriodTransactions(period?.id);
  const prevTxs = usePeriodTransactions(previous?.id);

  const data = useMemo(() => {
    if (!period || !txs.data || !categories.data || !profile.data || !goals.data || !movements.data)
      return null;
    const today = todayIn(profile.data.timezone);
    const cur = txs.data.map(toFinanceTx);
    const prev = previous && prevTxs.data ? prevTxs.data.map(toFinanceTx) : null;
    const range = { start: period.start_date, end: period.end_date };
    const allMovs = movements.data.map(toGoalMovement);
    const insights = buildInsights({
      periodNoun: periodNoun(periodConfigOf(profile.data)),
      period: range,
      today,
      categories: categories.data,
      current: cur,
      previous: prev,
      fixedTemplateIds: (templates.data ?? []).filter((t) => t.kind === 'fijo').map((t) => t.id),
      goals: goals.data.map((g) => ({
        name: g.name,
        balance: goalBalance(allMovs, g.id),
        target: g.target_amount,
        contributed: totalOf(allMovs.filter((m) => m.goalId === g.id && m.periodId === period.id)),
      })),
    });
    return {
      today,
      report: periodReport(cur, prev, categories.data),
      days: dailyTotals(cur, range),
      insights,
    };
  }, [
    period,
    previous,
    txs.data,
    prevTxs.data,
    categories.data,
    templates.data,
    profile.data,
    goals.data,
    movements.data,
  ]);

  if (!periods.data || !categories.data || !templates.data || !profile.data) return <LoadState />;
  if (!period) {
    return (
      <Screen>
        <T variant="title">Historial</T>
        <EmptyState icon="calendar" title="Aún no hay periodos" />
      </Screen>
    );
  }

  const maxCat = Math.max(1, ...(data?.report.byCategory.map((c) => c.amount) ?? [1]));
  const firstDow = (dayOfWeek(period.start_date) + 6) % 7; // lunes = 0

  return (
    <Screen>
      <T variant="title">Historial</T>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable
          onPress={() => setIndex((i) => Math.min(list.length - 1, i + 1))}
          disabled={index >= list.length - 1}
          accessibilityRole="button"
          accessibilityLabel="Periodo anterior"
          hitSlop={12}
          style={{ opacity: index >= list.length - 1 ? 0.3 : 1 }}
        >
          <Icon name="chevron-back" size={24} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <T style={{ fontWeight: '700' }}>{formatRange(period.start_date, period.end_date)}</T>
          <T variant="caption">
            {index === 0 ? 'Periodo actual' : period.status === 'cerrado' ? 'Cerrado' : 'Anterior'}
          </T>
        </View>
        <Pressable
          onPress={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          accessibilityRole="button"
          accessibilityLabel="Periodo siguiente"
          hitSlop={12}
          style={{ opacity: index === 0 ? 0.3 : 1 }}
        >
          <Icon name="chevron-forward" size={24} />
        </Pressable>
      </Row>
      <Segmented
        options={[
          { value: 'calendario', label: 'Calendario' },
          { value: 'resumen', label: 'Resumen' },
          { value: 'movimientos', label: 'Movimientos' },
        ]}
        value={view}
        onChange={setView}
      />

      {!data ? <LoadState /> : null}

      {data && view === 'resumen' ? (
        <>
          <Row style={{ gap: spacing.sm }}>
            <Card style={{ flex: 1, padding: spacing.md }}>
              <T variant="label">Ingresos</T>
              <Money cents={data.report.income} weight="800" />
            </Card>
            <Card style={{ flex: 1, padding: spacing.md }}>
              <T variant="label">Gastos</T>
              <Money cents={data.report.expenses} weight="800" />
            </Card>
            <Card style={{ flex: 1, padding: spacing.md }}>
              <T variant="label">Sobrante</T>
              <Money cents={data.report.leftover} weight="800" tone="auto" showIcon />
            </Card>
          </Row>
          {data.report.expensesChangePct !== null ? (
            <Row>
              <Chip
                label={`Gastos ${data.report.expensesChangePct > 0 ? '+' : ''}${data.report.expensesChangePct}% vs periodo anterior`}
                tone={data.report.expensesChangePct > 0 ? 'warning' : 'positive'}
                icon={data.report.expensesChangePct > 0 ? 'arrow-up' : 'arrow-down'}
              />
            </Row>
          ) : null}

          {data.insights.length > 0 ? (
            <>
              <SectionTitle>Lo que vimos</SectionTitle>
              {data.insights.map((ins) => (
                <Card key={ins.kind} style={{ gap: 4 }}>
                  <Row>
                    <Icon name={INSIGHT_ICON[ins.kind]} color={colors.primary} />
                    <T style={{ fontWeight: '700', flex: 1 }}>{ins.title}</T>
                  </Row>
                  <T variant="caption" color={colors.text}>
                    {ins.recommendation}
                  </T>
                </Card>
              ))}
            </>
          ) : null}

          <SectionTitle>Por categoría</SectionTitle>
          <Card style={{ gap: spacing.md }}>
            {data.report.byCategory.length === 0 ? (
              <T variant="caption">Sin gastos en este periodo.</T>
            ) : (
              data.report.byCategory.map((c) => {
                const cat = categories.data.find((x) => x.id === c.categoryId);
                return (
                  <View key={c.categoryId} style={{ gap: 4 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Row gap={6}>
                        {cat ? <CategoryIcon icon={cat.icon} color={cat.color} size={24} /> : null}
                        <T>{c.name}</T>
                      </Row>
                      <Row gap={6}>
                        {c.changePct !== null && c.changePct !== 0 ? (
                          <Chip
                            label={`${c.changePct > 0 ? '+' : ''}${c.changePct}%`}
                            tone={c.changePct > 20 ? 'warning' : 'neutral'}
                            icon={c.changePct > 0 ? 'arrow-up' : 'arrow-down'}
                          />
                        ) : null}
                        <Money cents={c.amount} size={fontSize.sm} />
                      </Row>
                    </Row>
                    <View style={{ height: 8, backgroundColor: colors.cardAlt, borderRadius: 4 }}>
                      <View
                        style={{
                          height: 8,
                          borderRadius: 4,
                          width: `${Math.max(2, Math.round((c.amount * 100) / maxCat))}%`,
                          backgroundColor: cat?.color ?? colors.primary,
                        }}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </Card>
        </>
      ) : null}

      {data && view === 'calendario' ? (
        <>
          <Card style={{ padding: spacing.sm }}>
            <View style={{ flexDirection: 'row' }}>
              {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                <Text
                  key={`${d}${i}`}
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    color: colors.textMuted,
                    fontSize: fontSize.xs,
                    fontWeight: '700',
                  }}
                >
                  {d}
                </Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: firstDow }).map((_, i) => (
                <View key={`pad${i}`} style={{ width: `${100 / 7}%` }} />
              ))}
              {data.days.map((d) => {
                const selected = selectedDay === d.date;
                const isToday = d.date === data.today;
                return (
                  <Pressable
                    key={d.date}
                    onPress={() => setSelectedDay(selected ? null : d.date)}
                    accessibilityRole="button"
                    accessibilityLabel={`Día ${parseISODate(d.date).day}`}
                    style={{ width: `${100 / 7}%`, padding: 2 }}
                  >
                    <View
                      style={{
                        borderRadius: radius.sm,
                        paddingVertical: 6,
                        alignItems: 'center',
                        gap: 2,
                        backgroundColor: selected ? colors.primarySoft : 'transparent',
                        borderWidth: isToday ? 1 : 0,
                        borderColor: colors.primary,
                        minHeight: 56,
                      }}
                    >
                      <Text
                        style={{ color: colors.text, fontWeight: '700', fontSize: fontSize.sm }}
                      >
                        {parseISODate(d.date).day}
                      </Text>
                      {d.total > 0 ? (
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          {hidden ? '•••' : formatCompact(d.total)}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: 'row', gap: 2 }}>
                        {d.categoryIds.slice(0, 3).map((cid) => (
                          <View
                            key={cid}
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 3,
                              backgroundColor:
                                categories.data.find((c) => c.id === cid)?.color ??
                                colors.textMuted,
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Card>
          {selectedDay ? (
            <Card style={{ paddingVertical: 0 }}>
              {(txs.data ?? []).filter((t) => t.date === selectedDay && t.status !== 'descartado')
                .length === 0 ? (
                <T style={{ paddingVertical: spacing.lg }} variant="caption">
                  Sin movimientos el {formatShortDate(selectedDay)}.
                </T>
              ) : (
                (txs.data ?? [])
                  .filter((t) => t.date === selectedDay && t.status !== 'descartado')
                  .map((t, i) => {
                    const cat = categoryOf(t, categories.data);
                    return (
                      <View key={t.id}>
                        {i > 0 ? <Divider /> : null}
                        <ListItem
                          title={txLabel(t, templates.data, categories.data)}
                          subtitle={t.status === 'pendiente' ? 'Pendiente' : cat?.name}
                          left={
                            cat ? (
                              <CategoryIcon icon={cat.icon} color={cat.color} size={30} />
                            ) : undefined
                          }
                          right={<Money cents={t.amount} signed={t.type !== 'gasto'} />}
                          onPress={() =>
                            router.push({ pathname: '/pago/[id]', params: { id: t.id } })
                          }
                        />
                      </View>
                    );
                  })
              )}
            </Card>
          ) : (
            <T variant="caption">Toca un día para ver sus movimientos.</T>
          )}
        </>
      ) : null}

      {data && view === 'movimientos' ? (
        <Card style={{ paddingVertical: 0 }}>
          {(txs.data ?? []).length === 0 ? (
            <EmptyState icon="list" title="Sin movimientos" />
          ) : (
            (txs.data ?? []).map((t, i) => {
              const cat = categoryOf(t, categories.data);
              const st = displayStatus({ status: t.status, date: t.date }, data.today);
              return (
                <View key={t.id}>
                  {i > 0 ? <Divider /> : null}
                  <ListItem
                    title={txLabel(t, templates.data, categories.data)}
                    subtitle={`${formatShortDate(t.date)}${
                      t.type === 'ajuste' ? ' · Ajuste de saldo' : ''
                    }${st === 'pendiente' ? ' · Pendiente' : ''}${st === 'vencido' ? ' · Vencido' : ''}${
                      st === 'descartado' ? ' · Descartado' : ''
                    }`}
                    left={
                      t.type === 'ingreso' ? (
                        <CategoryIcon icon="arrow-down" color={colors.positive} size={32} />
                      ) : t.type === 'ajuste' ? (
                        <CategoryIcon icon="swap-vertical" color={colors.primary} size={32} />
                      ) : cat ? (
                        <CategoryIcon icon={cat.icon} color={cat.color} size={32} />
                      ) : undefined
                    }
                    right={
                      <Money
                        cents={t.type === 'gasto' ? -t.amount : t.amount}
                        signed
                        tone={st === 'descartado' ? 'muted' : 'default'}
                      />
                    }
                    onPress={() => router.push({ pathname: '/pago/[id]', params: { id: t.id } })}
                  />
                </View>
              );
            })
          )}
        </Card>
      ) : null}
    </Screen>
  );
}
