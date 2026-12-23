import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { ProGate } from '@/components/ProLocked';
import {
  Banner,
  Button,
  Card,
  CategoryIcon,
  Chip,
  EmptyState,
  IconButton,
  ProgressBar,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { annualKeys, moveAnnual, useAnnualState } from '@/features/annual/data';
import { useCategories } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneyText } from '@/features/privacy';
import { formatShortDate, periodNoun } from '@/lib/finance';
import { periodConfigOf } from '@/features/data/mappers';
import { spacing, useTheme } from '@/theme';

/** Gastos anuales (Pro): apartar un poco cada periodo y pagar con lo apartado. */
export default function Anuales() {
  return (
    <Screen edges={[]}>
      <ProGate feature="gastosAnuales">
        <AnnualList />
      </ProGate>
    </Screen>
  );
}

function AnnualList() {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const money = useMoneyText();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const categories = useCategories();
  const state = useAnnualState(cs.profile, cs.period, cs.today);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.loading || !cs.period || !cs.profile) return <LoadState />;
  if (state.error) return <EmptyState icon="cloud-offline" title="No pudimos cargar" />;
  const period = cs.period;
  const noun = periodNoun(periodConfigOf(cs.profile));

  const setAside = async (expenseId: string, amount: number) => {
    setBusy(expenseId);
    setError(null);
    try {
      await moveAnnual({ userId, expenseId, periodId: period.id, amount });
      await qc.invalidateQueries({ queryKey: annualKeys.all });
    } catch {
      setError('No pudimos apartar. Intenta de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      {state.items.length === 0 ? (
        <Card>
          <EmptyState
            icon="calendar-number"
            title="Predial, seguro, refrendo…"
            body="Te decimos cuánto apartar cada periodo para llegar sin sustos."
          />
        </Card>
      ) : (
        state.items.map(({ row, plan }) => {
          const cat = categories.data?.find((c) => c.id === row.category_id);
          const pct = Math.min(100, Math.floor((plan.saved * 100) / row.amount));
          return (
            <Card key={row.id} style={{ gap: spacing.sm }}>
              <Row gap={spacing.md}>
                <CategoryIcon
                  icon={cat?.icon ?? 'calendar-number'}
                  color={cat?.color ?? colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700' }} numberOfLines={1}>
                    {row.name}
                  </T>
                  <T variant="caption">
                    {formatShortDate(row.due_date)} · {money(row.amount)}
                  </T>
                </View>
                {plan.payNow ? <Chip label="Toca pagar" tone="warning" /> : null}
                <IconButton
                  icon="create-outline"
                  label={`Editar ${row.name}`}
                  color={colors.link}
                  onPress={() =>
                    router.push({ pathname: '/anuales/editar', params: { id: row.id } })
                  }
                />
              </Row>
              <ProgressBar percent={pct} color={pct >= 100 ? colors.positive : colors.primary} />
              <T variant="caption">
                Apartado {money(plan.saved)} de {money(row.amount)}
              </T>
              {plan.payNow ? (
                <Button
                  title="Pagar con lo apartado"
                  icon="checkmark-circle"
                  small
                  onPress={() =>
                    router.push({ pathname: '/anuales/pagar', params: { id: row.id } })
                  }
                />
              ) : plan.due > 0 ? (
                <Button
                  title={`Apartar ${money(plan.due)} esta ${noun}`}
                  small
                  variant="secondary"
                  loading={busy === row.id}
                  onPress={() => setAside(row.id, plan.due)}
                />
              ) : (
                <T variant="caption" color={colors.positive}>
                  Listo por esta {noun}
                </T>
              )}
            </Card>
          );
        })
      )}
      <Button title="Nuevo gasto anual" icon="add" onPress={() => router.push('/anuales/editar')} />
    </>
  );
}
