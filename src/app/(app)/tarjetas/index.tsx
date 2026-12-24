import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProGate } from '@/components/ProLocked';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  EmptyState,
  ListItem,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { useCardsState } from '@/features/cards/data';
import { useProfile } from '@/features/data/queries';
import { useMoneySpoken, useMoneyText } from '@/features/privacy';
import {
  activeMsi,
  cardOwed,
  dueChip,
  formatShortDate,
  nextStatementToPay,
  statementCutFor,
  todayIn,
} from '@/lib/finance';
import { spacing, useTheme } from '@/theme';

/** Tarjetas de crédito (Pro): cuánto pagar y cuándo, y lo que llevas en el estado abierto. */
export default function Tarjetas() {
  return (
    <Screen edges={[]}>
      <ProGate feature="tarjetas">
        <CardsList />
      </ProGate>
    </Screen>
  );
}

function CardsList() {
  const router = useRouter();
  const money = useMoneyText();
  const spoken = useMoneySpoken();
  const { colors } = useTheme();
  const profile = useProfile();
  const today = todayIn(profile.data?.timezone);
  const state = useCardsState(today);

  if (state.loading) return <LoadState />;
  if (state.error)
    return <EmptyState icon="cloud-offline" title="No pudimos cargar tus tarjetas" />;

  const active = state.cards.filter((c) => c.row.is_active || cardOwed(c.statements) > 0);
  const msi = activeMsi(
    active.map((c) => c.card),
    state.purchases,
    today,
  );

  return (
    <>
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon="card"
            title="Agrega tu tarjeta"
            body="Te decimos cuánto pagar y antes de qué día."
          />
        </Card>
      ) : (
        active.map(({ row, card, statements }) => {
          const toPay = nextStatementToPay(statements.filter((s) => s.cutDate < today));
          const open = statements.find((s) => s.cutDate === statementCutFor(card.cutDay, today));
          const chip = toPay ? dueChip(toPay.dueDate, today) : null;
          return (
            <Card
              key={row.id}
              style={{ gap: spacing.sm }}
              onPress={() => router.push({ pathname: '/tarjetas/[id]', params: { id: row.id } })}
              accessibilityLabel={`Tarjeta ${row.name}${toPay ? `, paga ${spoken(toPay.total)} antes del ${formatShortDate(toPay.dueDate)}` : ', al corriente'}`}
            >
              <Row gap={spacing.md}>
                <CategoryIcon icon="card" color={colors.primary} size={44} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700' }} numberOfLines={2}>
                    {row.name}
                  </T>
                  {row.bank ? <T variant="caption">{row.bank}</T> : null}
                </View>
                {chip ? <Chip label={chip.label} tone={chip.tone} /> : null}
              </Row>
              {toPay ? (
                <Row style={{ justifyContent: 'space-between' }}>
                  <T>Paga antes del {formatShortDate(toPay.dueDate)}</T>
                  <Money cents={toPay.total} weight="800" />
                </Row>
              ) : (
                <T variant="caption">Al corriente</T>
              )}
              {open ? (
                <T variant="caption">
                  Llevas {money(open.total)} · corta el {formatShortDate(open.cutDate)}
                </T>
              ) : null}
            </Card>
          );
        })
      )}

      <Button title="Agregar tarjeta" icon="add" onPress={() => router.push('/tarjetas/editar')} />

      {msi.plans.length > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          <ListItem
            title="Meses sin intereses"
            subtitle={`${money(msi.monthlyTotal)} al mes`}
            left={<CategoryIcon icon="calendar" color={colors.primary} />}
            onPress={() => router.push('/tarjetas/msi')}
            chevron
          />
        </Card>
      ) : null}
    </>
  );
}
