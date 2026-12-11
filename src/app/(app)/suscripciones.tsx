import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ListItem,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { toFinanceTemplate, toFinanceTx } from '@/features/data/mappers';
import {
  useCategories,
  useProfile,
  useRecentTransactions,
  useTemplates,
} from '@/features/data/queries';
import { useMoneyText } from '@/features/privacy';
import { formatShortDate, subscriptionsSummary, todayIn } from '@/lib/finance';
import { spacing } from '@/theme';

export default function SuscripcionesScreen() {
  const router = useRouter();
  const money = useMoneyText();
  const templates = useTemplates();
  const categories = useCategories();
  const txs = useRecentTransactions();
  const profile = useProfile();

  const data = useMemo(() => {
    if (!templates.data || !categories.data || !txs.data || !profile.data) return null;
    const subsCat = categories.data.find((c) => c.slug === 'suscripciones');
    const subs = templates.data.filter(
      (t) => t.kind === 'fijo' && t.is_active && subsCat && t.category_id === subsCat.id,
    );
    return subscriptionsSummary(
      subs.map(toFinanceTemplate),
      txs.data.map(toFinanceTx),
      todayIn(profile.data.timezone),
    );
  }, [templates.data, categories.data, txs.data, profile.data]);

  if (!data) return <LoadState />;

  return (
    <Screen edges={[]}>
      <Row style={{ gap: spacing.md }}>
        <Card style={{ flex: 1 }}>
          <T variant="label">Al mes</T>
          <Money cents={data.totalMonthly} size={22} weight="700" />
        </Card>
        <Card style={{ flex: 1 }}>
          <T variant="label">Al año</T>
          <Money cents={data.totalAnnual} size={22} weight="700" />
        </Card>
      </Row>
      {data.items
        .filter((i) => i.priceChange)
        .map((i) => (
          <Banner
            key={`chg-${i.templateId}`}
            tone="warning"
            icon="trending-up"
            title={`${i.name} cambió de precio`}
            body={`Antes ${money(i.priceChange?.previous ?? 0)}, ahora ${money(
              i.priceChange?.current ?? 0,
            )}. Revisa si te conviene seguir.`}
          />
        ))}
      <Card style={{ paddingVertical: 0 }}>
        {data.items.length === 0 ? (
          <EmptyState
            icon="play-circle"
            title="Sin suscripciones"
            body='Agrega gastos fijos en la categoría "Suscripciones" (streaming, apps, gimnasio…).'
          />
        ) : (
          data.items.map((i, idx) => (
            <View key={i.templateId}>
              {idx > 0 ? <Divider /> : null}
              <ListItem
                title={i.name}
                subtitle={
                  i.nextCharge ? `Próximo cobro: ${formatShortDate(i.nextCharge)}` : 'Sin fecha'
                }
                right={
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Money cents={i.amount} />
                    {i.isAutopay ? <Chip label="Domiciliado" tone="primary" /> : null}
                  </View>
                }
                onPress={() =>
                  router.push({ pathname: '/config/gasto/[id]', params: { id: i.templateId } })
                }
                chevron
              />
            </View>
          ))
        )}
      </Card>
      <Button
        title="Agregar suscripción"
        variant="secondary"
        icon="add"
        onPress={() =>
          router.push({ pathname: '/config/gasto/[id]', params: { id: 'nuevo', kind: 'fijo' } })
        }
      />
    </Screen>
  );
}
