import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProGate } from '@/components/ProLocked';
import {
  Card,
  Divider,
  EmptyState,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useCardsState } from '@/features/cards/data';
import { useCategories, useProfile, useRecentTransactions } from '@/features/data/queries';
import { useMoneyText } from '@/features/privacy';
import { activeMsi, formatShortDate, todayIn } from '@/lib/finance';
import { fontSize, spacing } from '@/theme';

/** MSI activos (Pro): cuánto pagas al mes en total, por tarjeta y cuántos meses faltan. */
export default function MsiActivos() {
  return (
    <Screen edges={[]}>
      <ProGate feature="tarjetas">
        <MsiList />
      </ProGate>
    </Screen>
  );
}

function MsiList() {
  const money = useMoneyText();
  const profile = useProfile();
  const categories = useCategories();
  const recent = useRecentTransactions();
  const today = todayIn(profile.data?.timezone);
  const state = useCardsState(today);
  if (state.loading) return <LoadState />;

  const msi = activeMsi(
    state.cards.map((c) => c.card),
    state.purchases,
    today,
  );
  if (msi.plans.length === 0) return <EmptyState icon="calendar" title="Sin meses sin intereses" />;

  const label = (purchaseId: string) => {
    const t = recent.data?.find((x) => x.id === purchaseId);
    return t?.note ?? categories.data?.find((c) => c.id === t?.category_id)?.name ?? 'Compra';
  };

  return (
    <>
      <Card style={{ gap: spacing.xs }}>
        <T variant="label">Pagas al mes</T>
        <Money cents={msi.monthlyTotal} size={fontSize.xxl} weight="800" />
      </Card>

      {msi.byCard.map((bc) => {
        const card = state.cards.find((c) => c.card.id === bc.cardId);
        const plans = msi.plans.filter((p) => p.cardId === bc.cardId);
        return (
          <View key={bc.cardId} style={{ gap: spacing.sm }}>
            <SectionTitle right={<Money cents={bc.monthly} />}>
              {card?.row.name ?? 'Tarjeta'}
            </SectionTitle>
            <Card style={{ paddingVertical: 0 }}>
              {plans.map((p, i) => {
                const done = p.totalMonths - p.remainingMonths;
                return (
                  <View key={p.purchaseId} style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
                    {i > 0 ? <Divider /> : null}
                    <Row style={{ justifyContent: 'space-between' }}>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontWeight: '600' }} numberOfLines={1}>
                          {label(p.purchaseId)}
                        </T>
                        <T variant="caption">
                          {money(p.total)} a {p.totalMonths} meses ·{' '}
                          {p.remainingMonths === 1
                            ? 'falta 1 mes'
                            : `faltan ${p.remainingMonths} meses`}
                        </T>
                      </View>
                      <Money cents={p.monthly} />
                    </Row>
                    <ProgressBar percent={(done * 100) / p.totalMonths} height={6} />
                    <T variant="caption">
                      Te quedan {money(p.remainingAmount)} · último corte{' '}
                      {formatShortDate(p.lastCut)}
                    </T>
                  </View>
                );
              })}
            </Card>
          </View>
        );
      })}
    </>
  );
}
