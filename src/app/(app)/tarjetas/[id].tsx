import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProGate } from '@/components/ProLocked';
import {
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  Icon,
  IconButton,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useCardsState } from '@/features/cards/data';
import { useCategories, useProfile, useRecentTransactions } from '@/features/data/queries';
import { useMoneyText } from '@/features/privacy';
import {
  cardOwed,
  dueChip,
  formatShortDate,
  nextStatementToPay,
  statementCutFor,
  todayIn,
  type Statement,
} from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

/** Detalle de una tarjeta (Pro): qué pagar, el estado abierto y los anteriores. */
export default function TarjetaDetalle() {
  return (
    <Screen edges={[]}>
      <ProGate feature="tarjetas">
        <Detail />
      </ProGate>
    </Screen>
  );
}

function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const money = useMoneyText();
  const { colors } = useTheme();
  const profile = useProfile();
  const categories = useCategories();
  const recent = useRecentTransactions();
  const today = todayIn(profile.data?.timezone);
  const state = useCardsState(today);
  const entry = state.cards.find((c) => c.row.id === id);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (entry) {
      navigation.setOptions({
        title: entry.row.name,
        headerRight: () => (
          <IconButton
            icon="create-outline"
            label="Editar tarjeta"
            color={colors.link}
            onPress={() => router.push({ pathname: '/tarjetas/editar', params: { id } })}
          />
        ),
      });
    }
  }, [entry, navigation, colors.link, router, id]);

  if (state.loading) return <LoadState />;
  if (!entry) return <EmptyState icon="card" title="No encontramos la tarjeta" />;

  const { card, statements, row } = entry;
  const openCut = statementCutFor(card.cutDay, today);
  const toPay = nextStatementToPay(statements.filter((s) => s.cutDate < today));
  const current = statements.find((s) => s.cutDate === openCut);
  const owed = cardOwed(statements);
  const past = statements
    .filter((s) => s.cutDate < today)
    .reverse()
    .slice(0, 6);
  const names = new Map(
    (recent.data ?? []).map((t) => [
      t.id,
      t.note ?? categories.data?.find((c) => c.id === t.category_id)?.name ?? 'Compra',
    ]),
  );

  const statementRows = (s: Statement) => (
    <View style={{ gap: spacing.sm, paddingTop: spacing.sm }}>
      {s.previousBalance !== 0 ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="caption">
            {s.previousBalance > 0 ? 'Quedó del estado anterior' : 'Saldo a favor'}
          </T>
          <Money cents={s.previousBalance} size={fontSize.sm} tone="muted" />
        </Row>
      ) : null}
      {s.items.map((it) => (
        <Row key={`${it.purchaseId}-${it.number ?? 0}`} style={{ justifyContent: 'space-between' }}>
          <T variant="caption" style={{ flex: 1 }} numberOfLines={1}>
            {names.get(it.purchaseId) ?? 'Compra'} · {formatShortDate(it.date)}
            {it.kind === 'msi' ? ` · ${it.number}/${it.of} MSI` : ''}
          </T>
          <Money cents={it.amount} size={fontSize.sm} tone="muted" />
        </Row>
      ))}
      {s.items.length === 0 && s.previousBalance === 0 ? (
        <T variant="caption">Sin compras</T>
      ) : null}
    </View>
  );

  return (
    <>
      {toPay ? (
        <Card style={{ gap: spacing.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="label">Por pagar</T>
            <Chip {...dueChip(toPay.dueDate, today)} />
          </Row>
          <Money cents={toPay.total} size={fontSize.xxl} weight="800" />
          <T variant="caption">
            Corte {formatShortDate(toPay.cutDate)} · paga antes del {formatShortDate(toPay.dueDate)}
          </T>
          {toPay.carriedWithInterest ? (
            <Banner
              tone="warning"
              icon="alert-circle"
              title={`Incluye ${money(toPay.previousBalance)} que quedaron pendientes`}
              body="Tu banco cobra intereses por eso. Cuando lleguen, regístralos en Recargos e intereses."
            />
          ) : null}
          <Button
            title="Pagar"
            icon="checkmark-circle"
            onPress={() =>
              router.push({ pathname: '/tarjetas/pagar', params: { id, cut: toPay.cutDate } })
            }
          />
        </Card>
      ) : (
        <Banner tone="positive" icon="checkmark-circle" title="Al corriente" />
      )}

      {current ? (
        <Card style={{ gap: spacing.xs }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="label">Llevas en este corte</T>
            <Money cents={current.total} weight="800" />
          </Row>
          <T variant="caption">
            Corta el {formatShortDate(current.cutDate)} · pagas el{' '}
            {formatShortDate(current.dueDate)}
          </T>
          {statementRows(current)}
        </Card>
      ) : null}

      {row.credit_limit ? (
        <Card style={{ gap: spacing.xs }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="label">Disponible</T>
            <Money cents={row.credit_limit - owed} weight="800" />
          </Row>
          <T variant="caption">
            Límite {money(row.credit_limit)} · incluye meses sin intereses por pagar
          </T>
        </Card>
      ) : null}

      {past.length > 0 ? (
        <>
          <SectionTitle>Estados anteriores</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {past.map((s, i) => {
              const expanded = open === s.cutDate;
              return (
                <View key={s.cutDate} style={{ paddingVertical: spacing.md }}>
                  {i > 0 ? <Divider /> : null}
                  <Pressable
                    onPress={() => setOpen(expanded ? null : s.cutDate)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    style={{ minHeight: 44, justifyContent: 'center' }}
                  >
                    <Row style={{ justifyContent: 'space-between' }}>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontWeight: '600' }}>Corte {formatShortDate(s.cutDate)}</T>
                        <T variant="caption">
                          {s.settled
                            ? s.carry > 0
                              ? `Pagaste ${money(s.paid)} · quedaron ${money(s.carry)}`
                              : `Pagaste ${money(s.paid)}`
                            : `Vence ${formatShortDate(s.dueDate)}`}
                        </T>
                      </View>
                      <Money cents={s.total} />
                      <Icon
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={colors.textMuted}
                      />
                    </Row>
                  </Pressable>
                  {expanded ? statementRows(s) : null}
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
    </>
  );
}
