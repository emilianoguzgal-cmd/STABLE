import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  Divider,
  EmptyState,
  Icon,
  IconButton,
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
  useRecentTransactions,
  useTemplates,
} from '@/features/data/queries';
import { FilterPanel, SearchBar, SearchResults } from '@/features/history/HistorySearch';
import { useMaskMoney } from '@/features/privacy';
import {
  buildInsights,
  dailyTotals,
  dayOfWeek,
  displayStatus,
  EMPTY_FILTERS,
  getPeriodForDate,
  hasActiveSearch,
  searchEventProps,
  formatRange,
  formatShortDate,
  goalBalance,
  parseISODate,
  periodNoun,
  periodReport,
  todayIn,
  totalOf,
  type Insight,
  type SearchFilters,
} from '@/lib/finance';
import { track } from '@/lib/analytics';
import { useHasFeature } from '@/lib/plan';
import { fontSize, radius, spacing, useTheme } from '@/theme';
import { GuideTarget, useGuide } from '@/features/guides/GuideProvider';

type View_ = 'calendario' | 'resumen' | 'movimientos';

const INSIGHT_ICON: Record<Insight['kind'], 'trending-up' | 'alert-circle' | 'time' | 'flag'> = {
  subida: 'trending-up',
  recargos: 'alert-circle',
  vencidos: 'time',
  metas: 'flag',
};

export default function Historial() {
  const router = useRouter();
  const isPro = useHasFeature('analisis');
  const mask = useMaskMoney();
  const { colors } = useTheme();
  const profile = useProfile();
  const periods = usePeriods();
  const categories = useCategories();
  const templates = useTemplates();
  const goals = useGoals();
  const movements = useGoalMovements();
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View_>('resumen');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [filters, setFilters] = useState<SearchFilters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Búsqueda: en lo guardado de los últimos 13 meses (funciona sin internet)
  const recent = useRecentTransactions();
  const searching = hasActiveSearch(filters);
  // Analítica: un evento por búsqueda (cuando deja de escribir), solo qué filtros se usaron
  useEffect(() => {
    if (!searching) return;
    const t = setTimeout(() => track('search_used', searchEventProps(filters)), 1500);
    return () => clearTimeout(t);
  }, [filters, searching]);
  const searchContext = useMemo(() => {
    if (!profile.data) return null;
    const today = todayIn(profile.data.timezone);
    const cur = getPeriodForDate(periodConfigOf(profile.data), today);
    return { today, period: { start: cur.start, end: cur.end } };
  }, [profile.data]);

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
      fixedTemplateIds: (templates.data ?? [])
        .filter((t) => t.kind !== 'variable')
        .map((t) => t.id),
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

  useGuide('historial', !!periods.data && !!categories.data && !!templates.data && !!profile.data);
  if (!periods.data || !categories.data || !templates.data || !profile.data) return <LoadState />;
  if (!period) {
    return (
      <Screen>
        <T variant="title">Historial</T>
        <EmptyState icon="calendar" title="Aún no hay historial" />
      </Screen>
    );
  }

  const pastPeriod =
    periodNoun(periodConfigOf(profile.data)) === 'quincena'
      ? 'la quincena pasada'
      : 'el mes pasado';
  const maxCat = Math.max(1, ...(data?.report.byCategory.map((c) => c.amount) ?? [1]));
  const firstDow = (dayOfWeek(period.start_date) + 6) % 7; // lunes = 0
  // El calendario abre con un día elegido (hoy, o el último del periodo) para no necesitar instrucciones
  const day = selectedDay ?? (data ? (index === 0 ? data.today : period.end_date) : null);
  const visibleTxs = txs.data ?? [];
  // Movimientos agrupados por día: la fecha va una vez como título, no en cada fila
  const byDay: { date: string; items: typeof visibleTxs }[] = [];
  for (const t of visibleTxs) {
    const last = byDay[byDay.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else byDay.push({ date: t.date, items: [t] });
  }

  const periodViews = (
    <>
      <GuideTarget id="historial.periodo">
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton
            icon="chevron-back"
            label="Periodo anterior"
            onPress={() => {
              setIndex((i) => Math.min(list.length - 1, i + 1));
              setSelectedDay(null);
            }}
            disabled={index >= list.length - 1}
          />
          <T style={{ fontWeight: '700' }}>{formatRange(period.start_date, period.end_date)}</T>
          <IconButton
            icon="chevron-forward"
            label="Periodo siguiente"
            onPress={() => {
              setIndex((i) => Math.max(0, i - 1));
              setSelectedDay(null);
            }}
            disabled={index === 0}
          />
        </Row>
      </GuideTarget>
      <Segmented
        options={[
          { value: 'resumen', label: 'Resumen' },
          { value: 'calendario', label: 'Calendario' },
          { value: 'movimientos', label: 'Movimientos' },
        ]}
        value={view}
        onChange={setView}
      />

      {!data ? <LoadState /> : null}

      {data && view === 'resumen' ? (
        <>
          <Card style={{ gap: spacing.md }}>
            <View>
              <T variant="label">{data.report.leftover < 0 ? 'Te faltó' : 'Te sobró'}</T>
              <Money
                cents={Math.abs(data.report.leftover)}
                size={fontSize.hero}
                weight="800"
                style={data.report.leftover < 0 ? { color: colors.danger } : undefined}
                fit
              />
            </View>
            <Divider />
            <Row gap={spacing.lg}>
              <View style={{ flex: 1 }}>
                <T variant="label">Ingresos</T>
                <Money cents={data.report.income} size={fontSize.lg} weight="700" fit />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="label">Gastos</T>
                <Money cents={data.report.expenses} size={fontSize.lg} weight="700" fit />
              </View>
            </Row>
            {data.report.expensesChangePct !== null ? (
              <Chip
                label={`Gastaste ${Math.abs(data.report.expensesChangePct)}% ${data.report.expensesChangePct > 0 ? 'más' : 'menos'} que ${pastPeriod}`}
                tone={data.report.expensesChangePct > 0 ? 'warning' : 'positive'}
                icon={data.report.expensesChangePct > 0 ? 'arrow-up' : 'arrow-down'}
              />
            ) : null}
          </Card>

          {data.insights.length > 0 ? (
            <>
              <SectionTitle>Lo que vimos</SectionTitle>
              {data.insights.map((ins) => (
                <Card key={ins.kind} style={{ gap: 4 }}>
                  <Row>
                    <Icon name={INSIGHT_ICON[ins.kind]} color={colors.link} />
                    <T style={{ fontWeight: '700', flex: 1 }}>{mask(ins.title)}</T>
                  </Row>
                  <T variant="caption" color={colors.text}>
                    {mask(ins.recommendation)}
                  </T>
                </Card>
              ))}
            </>
          ) : null}

          <SectionTitle>Por categoría</SectionTitle>
          <Card style={{ gap: spacing.md }}>
            {data.report.byCategory.length === 0 ? (
              <EmptyState icon="leaf" title="Sin gastos en este periodo" />
            ) : (
              data.report.byCategory.map((c) => {
                const cat = categories.data.find((x) => x.id === c.categoryId);
                return (
                  <View key={c.categoryId} style={{ gap: 4 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Row gap={spacing.sm} style={{ flex: 1 }}>
                        {cat ? <CategoryIcon icon={cat.icon} color={cat.color} size={32} /> : null}
                        <T style={{ flexShrink: 1 }} numberOfLines={2}>
                          {c.name}
                        </T>
                      </Row>
                      <Row gap={6}>
                        {/* Solo si subió de verdad: lo demás no cambia ninguna decisión */}
                        {c.changePct !== null && c.changePct > 20 ? (
                          <Chip label={`+${c.changePct}%`} tone="warning" icon="arrow-up" />
                        ) : null}
                        <Money cents={c.amount} />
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
                const selected = day === d.date;
                const isToday = d.date === data.today;
                return (
                  <Pressable
                    key={d.date}
                    onPress={() => setSelectedDay(d.date)}
                    accessibilityRole="button"
                    accessibilityLabel={`Día ${parseISODate(d.date).day}${isToday ? ', hoy' : ''}${d.total > 0 ? ', con gastos' : ''}`}
                    accessibilityState={{ selected }}
                    style={{ width: `${100 / 7}%`, padding: 2 }}
                  >
                    <View
                      style={{
                        borderRadius: radius.sm,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        backgroundColor: selected ? colors.primarySoft : 'transparent',
                        borderWidth: isToday || selected ? 2 : 0,
                        borderColor: isToday ? colors.link : colors.primary,
                        minHeight: 52,
                      }}
                    >
                      <Text
                        style={{ color: colors.text, fontWeight: '600', fontSize: fontSize.md }}
                      >
                        {parseISODate(d.date).day}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                        {d.categoryIds.slice(0, 3).map((cid) => (
                          <View
                            key={cid}
                            style={{
                              width: 6,
                              height: 6,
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
          {day ? (
            <Card style={{ paddingVertical: 0 }}>
              <Row style={{ justifyContent: 'space-between', paddingTop: spacing.lg }}>
                <T variant="subtitle">{formatShortDate(day)}</T>
                <Row gap={4}>
                  <T variant="caption">Gastaste</T>
                  <Money cents={data.days.find((d) => d.date === day)?.total ?? 0} weight="700" />
                </Row>
              </Row>
              {(txs.data ?? []).filter((t) => t.date === day && t.status !== 'descartado')
                .length === 0 ? (
                <T style={{ paddingVertical: spacing.lg }} variant="caption">
                  Sin movimientos el {formatShortDate(day)}.
                </T>
              ) : (
                (txs.data ?? [])
                  .filter((t) => t.date === day && t.status !== 'descartado')
                  .map((t, i) => {
                    const cat = categoryOf(t, categories.data);
                    return (
                      <View key={t.id}>
                        {i > 0 ? <Divider /> : null}
                        <ListItem
                          title={txLabel(t, templates.data, categories.data)}
                          subtitle={t.status === 'pendiente' ? 'Pendiente' : undefined}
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
          ) : null}
        </>
      ) : null}

      {data && view === 'movimientos' ? (
        byDay.length === 0 ? (
          <Card>
            <EmptyState icon="list" title="Sin movimientos" />
          </Card>
        ) : (
          byDay.map((g) => (
            <View key={g.date} style={{ gap: spacing.xs }}>
              <T variant="label">{formatShortDate(g.date)}</T>
              <Card style={{ paddingVertical: 0 }}>
                {g.items.map((t, i) => {
                  const cat = categoryOf(t, categories.data);
                  const st = displayStatus({ status: t.status, date: t.date }, data.today);
                  // Solo las excepciones; lo normal (pagado) no lleva subtítulo
                  const note =
                    t.type === 'ajuste'
                      ? 'Saldo editado'
                      : st === 'pendiente'
                        ? 'Pendiente'
                        : st === 'vencido'
                          ? 'Vencido'
                          : st === 'descartado'
                            ? 'Descartado'
                            : undefined;
                  return (
                    <View key={t.id}>
                      {i > 0 ? <Divider /> : null}
                      <ListItem
                        title={txLabel(t, templates.data, categories.data)}
                        subtitle={note}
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
                        onPress={() =>
                          router.push({ pathname: '/pago/[id]', params: { id: t.id } })
                        }
                      />
                    </View>
                  );
                })}
              </Card>
            </View>
          ))
        )
      ) : null}
    </>
  );

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">Historial</T>
        <Button
          title="Análisis"
          icon={isPro ? 'analytics' : 'lock-closed'}
          small
          variant="secondary"
          onPress={() => router.push('/analisis')}
        />
      </Row>
      <GuideTarget id="historial.buscar">
        <SearchBar
          filters={filters}
          onChange={setFilters}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((o) => !o)}
        />
      </GuideTarget>
      {filtersOpen ? (
        <FilterPanel
          filters={filters}
          onChange={setFilters}
          categories={categories.data}
          periodNoun={periodNoun(periodConfigOf(profile.data))}
          onDone={() => setFiltersOpen(false)}
        />
      ) : null}
      {searching ? (
        recent.data && searchContext ? (
          <SearchResults
            filters={filters}
            onChange={setFilters}
            transactions={recent.data}
            templates={templates.data}
            categories={categories.data}
            context={searchContext}
            periodNoun={periodNoun(periodConfigOf(profile.data))}
          />
        ) : (
          <LoadState />
        )
      ) : (
        periodViews
      )}
    </Screen>
  );
}
