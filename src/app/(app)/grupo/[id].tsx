import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { PaymentRow } from '@/components/PaymentRow';
import {
  Button,
  Card,
  Divider,
  EmptyState,
  Icon,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useCategories, useGroups, useTemplates } from '@/features/data/queries';
import { markPaid } from '@/features/data/txMutations';
import { txLabel } from '@/features/data/labels';
import { useCurrentSummary } from '@/features/data/useSummary';
import { track } from '@/lib/analytics';
import { formatShortDate, totalOf } from '@/lib/finance';
import { spacing, useTheme } from '@/theme';

/** Detalle de un grupo en Inicio: ver y pagar los gastos individuales. */
export default function GrupoDetalle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const groups = useGroups();
  const templates = useTemplates();
  const categories = useCategories();
  const [busy, setBusy] = useState(false);

  const group = groups.data?.find((g) => g.id === id);
  if (!group || !templates.data || !categories.data || !cs.period) return <LoadState />;

  const memberIds = templates.data.filter((t) => t.group_id === group.id).map((t) => t.id);
  const items = cs.transactions.filter(
    (t) => t.type === 'gasto' && t.template_id && memberIds.includes(t.template_id),
  );
  const pending = items
    .filter((t) => t.status === 'pendiente')
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const paid = items.filter((t) => t.status === 'pagado');
  const billIds = new Set(templates.data.filter((t) => t.kind === 'recibo').map((t) => t.id));
  const isBill = (t: (typeof items)[number]) => !!t.template_id && billIds.has(t.template_id);
  const fixedPending = pending.filter((t) => !isBill(t));
  const hasBills = fixedPending.length < pending.length;

  const payOne = async (txId: string) => {
    const tx = pending.find((t) => t.id === txId);
    if (!tx) return;
    // Recibo variable: primero se confirma el monto real
    if (isBill(tx)) {
      router.push({ pathname: '/recibo/[id]', params: { id: tx.id } });
      return;
    }
    await markPaid(tx);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    track('payment_marked_paid', { source: 'grupo' });
    await qc.invalidateQueries({ queryKey: ['transactions'] });
  };

  const payAll = async () => {
    setBusy(true);
    for (const t of fixedPending) await markPaid(t);
    track('payment_marked_paid', { source: 'grupo_todos', count: fixedPending.length });
    await qc.invalidateQueries({ queryKey: ['transactions'] });
    setBusy(false);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ headerShown: true, title: group.name }} />
      <Card style={{ gap: spacing.xs }}>
        <T variant="label">Falta pagar</T>
        <Money cents={totalOf(pending)} size={30} weight="800" />
        <T variant="caption">
          {pending.length} de {items.length} pagos pendientes este periodo
        </T>
      </Card>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {pending.length === 0 ? (
          <EmptyState icon="checkmark-done" title="Todo el grupo está pagado" />
        ) : (
          pending.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <PaymentRow
                title={txLabel(t, templates.data, categories.data)}
                amount={t.amount}
                date={t.date}
                today={cs.today}
                extra={isBill(t) ? <T variant="caption">estimado</T> : undefined}
                onPress={() => router.push({ pathname: '/pago/[id]', params: { id: t.id } })}
                onSwipePaid={() => payOne(t.id)}
              />
            </View>
          ))
        )}
      </Card>
      {pending.length > 1 && fixedPending.length > 0 ? (
        <>
          <Button
            title={hasBills ? 'Marcar pagados los fijos' : 'Marcar todos pagados'}
            icon="checkmark-done"
            onPress={payAll}
            loading={busy}
          />
          {hasBills ? (
            <T variant="caption" align="center">
              Los recibos (luz, agua, gas) se confirman uno por uno con su monto real.
            </T>
          ) : null}
        </>
      ) : null}
      {paid.length > 0 ? (
        <>
          <SectionTitle>Pagados</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {paid.map((t, i) => (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={txLabel(t, templates.data, categories.data)}
                  subtitle={formatShortDate(t.date)}
                  left={<Icon name="checkmark-circle" color={colors.positive} />}
                  right={<Money cents={t.amount} tone="muted" />}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Row style={{ justifyContent: 'center' }}>
        <Button
          title="Editar grupo"
          variant="ghost"
          icon="create-outline"
          onPress={() => router.push({ pathname: '/config/grupo/[id]', params: { id: group.id } })}
        />
      </Row>
    </Screen>
  );
}
