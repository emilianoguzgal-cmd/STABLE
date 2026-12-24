import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { MonthBars, SparkBars } from '@/components/charts';
import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProGate } from '@/components/ProLocked';
import {
  Button,
  Card,
  CategoryIcon,
  Divider,
  EmptyState,
  Icon,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { periodConfigOf, toFinanceTemplate, toFinanceTx } from '@/features/data/mappers';
import { useCategories, useRecentTransactions, useTemplates } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneySpoken, useMoneyText } from '@/features/privacy';
import {
  billForecast,
  comparePeriodsToDate,
  formatShortDate,
  getPreviousPeriod,
  monthlyTrend,
  periodNoun,
  topChanges,
} from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

/** Análisis (Pro): tendencia, comparación, lo que más cambió y recibos que vienen. */
export default function Analisis() {
  return (
    <Screen edges={[]}>
      <ProGate feature="analisis">
        <Analysis />
      </ProGate>
    </Screen>
  );
}

const BASIS_TEXT = {
  temporada: 'Según la misma temporada del año pasado',
  recientes: 'Según tus últimos recibos',
  capturado: 'Según el monto que pusiste',
} as const;

function Analysis() {
  const money = useMoneyText();
  const spoken = useMoneySpoken();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const recent = useRecentTransactions();
  const templates = useTemplates();
  const categories = useCategories();
  const [showAll, setShowAll] = useState(false);

  const data = useMemo(() => {
    if (!cs.profile || !cs.period || !recent.data || !templates.data) return null;
    const txs = recent.data.map(toFinanceTx);
    const config = periodConfigOf(cs.profile);
    const current = { start: cs.period.start_date, end: cs.period.end_date };
    return {
      noun: periodNoun(config),
      trend: monthlyTrend(txs, cs.today, 6),
      compare: comparePeriodsToDate(txs, current, getPreviousPeriod(config, current), cs.today),
      bills: billForecast(templates.data.map(toFinanceTemplate), txs, cs.today),
    };
  }, [cs.profile, cs.period, cs.today, recent.data, templates.data]);

  if (!data || !categories.data) return <LoadState />;
  const { trend, compare, bills, noun } = data;
  const cat = (id: string) => categories.data?.find((c) => c.id === id);
  const catName = (id: string) => cat(id)?.name ?? 'Sin categoría';
  const changes = topChanges(compare, 3);
  const hasSpend = trend.monthTotals.some((v) => v > 0);
  const cats = showAll ? trend.categories : trend.categories.slice(0, 5);

  if (!hasSpend && bills.length === 0)
    return (
      <Card>
        <EmptyState
          icon="analytics"
          title="Aún no hay datos"
          body="Registra tus gastos y aquí verás cómo cambian."
        />
      </Card>
    );

  const diff = compare.current - compare.previous;

  return (
    <>
      <SectionTitle>Esta {noun} vs la anterior</SectionTitle>
      <Card style={{ gap: spacing.sm }}>
        <T variant="caption">
          Primeros {compare.days} {compare.days === 1 ? 'día' : 'días'} de cada {noun}
        </T>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <T variant="caption">Esta</T>
            <Money cents={compare.current} size={fontSize.xl} weight="800" />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T variant="caption">Anterior</T>
            <Money cents={compare.previous} size={fontSize.lg} />
          </View>
        </Row>
        {compare.changePct !== null && diff !== 0 ? (
          <Row gap={spacing.xs}>
            <Icon
              name={diff > 0 ? 'arrow-up' : 'arrow-down'}
              size={16}
              color={diff > 0 ? colors.warning : colors.positive}
            />
            <T>
              Gastas {money(Math.abs(diff))} {diff > 0 ? 'más' : 'menos'} (
              {Math.abs(compare.changePct)}%)
            </T>
          </Row>
        ) : compare.previous === 0 ? (
          <T variant="caption">Aún no hay {noun} anterior para comparar.</T>
        ) : (
          <T>Igual que la anterior</T>
        )}
      </Card>

      {changes.length > 0 ? (
        <>
          <SectionTitle>Lo que más cambió</SectionTitle>
          <Card style={{ paddingVertical: spacing.xs }}>
            {changes.map((c, i) => {
              const k = cat(c.categoryId);
              const up = c.diff > 0;
              return (
                <View key={c.categoryId}>
                  {i > 0 ? <Divider /> : null}
                  <Row gap={spacing.md} style={{ paddingVertical: spacing.sm }}>
                    <CategoryIcon icon={k?.icon ?? 'pricetag'} color={k?.color ?? colors.primary} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '700' }} numberOfLines={2}>
                        {catName(c.categoryId)}
                      </T>
                      <T variant="caption">
                        {money(c.previous)} → {money(c.current)}
                      </T>
                    </View>
                    <Row gap={4}>
                      <Icon
                        name={up ? 'arrow-up' : 'arrow-down'}
                        size={14}
                        color={up ? colors.warning : colors.positive}
                      />
                      <T style={{ fontWeight: '700' }}>
                        {up ? '+' : '−'}
                        {money(Math.abs(c.diff))}
                      </T>
                    </Row>
                  </Row>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {hasSpend ? (
        <>
          <SectionTitle>Últimos 6 meses</SectionTitle>
          <Card>
            <MonthBars
              values={trend.monthTotals}
              labels={trend.months.map((m) => m.label)}
              average={trend.average}
              format={money}
              speak={spoken}
              title="Gasto por mes"
            />
          </Card>

          <SectionTitle>Por categoría</SectionTitle>
          <Card style={{ paddingVertical: spacing.xs }}>
            {cats.map((c, i) => {
              const k = cat(c.categoryId);
              const thisMonth = c.totals[c.totals.length - 1] ?? 0;
              return (
                <View key={c.categoryId}>
                  {i > 0 ? <Divider /> : null}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      paddingVertical: spacing.sm,
                    }}
                    accessible
                    accessibilityLabel={`${catName(c.categoryId)}: ${trend.months
                      .map((m, j) => `${m.label} ${spoken(c.totals[j] ?? 0)}`)
                      .join(', ')}`}
                  >
                    <CategoryIcon icon={k?.icon ?? 'pricetag'} color={k?.color ?? colors.primary} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '700' }} numberOfLines={2}>
                        {catName(c.categoryId)}
                      </T>
                      <T variant="caption">
                        Este mes {money(thisMonth)} · 6 meses {money(c.total)}
                      </T>
                    </View>
                    <SparkBars values={c.totals} />
                  </View>
                </View>
              );
            })}
          </Card>
          {trend.categories.length > 5 ? (
            <Button
              title={showAll ? 'Ver menos' : `Ver las ${trend.categories.length}`}
              variant="ghost"
              small
              onPress={() => setShowAll((v) => !v)}
            />
          ) : null}
        </>
      ) : null}

      {bills.length > 0 ? (
        <>
          <SectionTitle>Recibos que vienen</SectionTitle>
          <Card style={{ paddingVertical: spacing.xs }}>
            {bills.map((b, i) => {
              const diffLast = b.last !== null ? b.amount - b.last : 0;
              return (
                <View key={b.templateId}>
                  {i > 0 ? <Divider /> : null}
                  <Row gap={spacing.md} style={{ paddingVertical: spacing.sm }}>
                    <CategoryIcon icon="receipt" color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '700' }} numberOfLines={2}>
                        {b.name} · {formatShortDate(b.nextDate)}
                      </T>
                      <T variant="caption">{BASIS_TEXT[b.basis]}</T>
                      {b.last !== null && diffLast !== 0 ? (
                        <T variant="caption">
                          {money(Math.abs(diffLast))} {diffLast > 0 ? 'más' : 'menos'} que el último
                        </T>
                      ) : null}
                    </View>
                    <Money cents={b.amount} />
                  </Row>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
    </>
  );
}
