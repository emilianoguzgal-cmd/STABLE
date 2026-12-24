import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Share, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProLocked } from '@/components/ProLocked';
import {
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useCategories } from '@/features/data/queries';
import {
  deleteSettlement,
  deleteSharedExpense,
  leaveGroup,
  setGroupArchived,
  sharedKeys,
} from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { formatInviteCode, formatShortDate, groupSummary, myDebts } from '@/lib/finance';
import { useHasFeature, usePlan } from '@/lib/plan';
import { canAddGroup } from '@/lib/planConfig';
import { fontSize, spacing, useTheme } from '@/theme';

const FREE_HISTORY = 5;

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [
    { text: 'Cancelar', style: 'cancel' },
    { text: action, style: 'destructive', onPress: run },
  ]);
}

/** Un grupo: quién debe a quién, invitar, gastos y liquidaciones. */
export default function Grupo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const me = useUserId();
  const plan = usePlan();
  const shared = useShared();
  const categories = useCategories();
  const isPro = useHasFeature('compartidasPro');
  const [error, setError] = useState<string | null>(null);

  const g = shared.groups.find((x) => x.group.id === id);
  if (shared.loading) return <LoadState />;
  if (!g) {
    return (
      <Screen>
        <T align="center">Ya no estás en este grupo.</T>
      </Screen>
    );
  }
  const name = shared.nameOf;
  const mine = myDebts(g.debts, me);
  const others = g.debts.filter((d) => d.from !== me && d.to !== me);
  const moves = [
    ...g.expenses.map((e) => ({ kind: 'gasto' as const, date: e.date, id: e.id, e })),
    ...g.settlements.map((s) => ({ kind: 'pago' as const, date: s.date, id: s.id, s })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const shown = isPro ? moves : moves.slice(0, FREE_HISTORY);
  const catName = (slug: string | null) =>
    categories.data?.find((c) => c.slug === slug)?.name ?? 'Sin categoría';
  const summary = isPro ? groupSummary(g.expenses) : null;
  const code = formatInviteCode(g.group.invite_code);
  const settled = g.mine.teDeben === 0 && g.mine.debes === 0;

  const invite = async () => {
    const url = Linking.createURL('/compartidos/unirse', {
      queryParams: { code: g.group.invite_code },
    });
    await Share.share({
      message: `Únete a "${g.group.name}" en STABL con el código ${code}\n${url}`,
    }).catch(() => undefined);
  };

  const refresh = () => qc.invalidateQueries({ queryKey: sharedKeys.all });

  const archive = async () => {
    // Desarchivar cuenta como un grupo activo más (límite del plan gratis)
    if (g.group.is_archived && !canAddGroup(plan, shared.activeCount)) {
      setError('Con el plan gratis tienes 1 grupo activo.');
      return;
    }
    try {
      await setGroupArchived(g.group.id, !g.group.is_archived);
      await refresh();
    } catch {
      setError('Necesitas internet.');
    }
  };

  const leave = () =>
    confirm('¿Salir del grupo?', 'Dejas de verlo.', 'Salir', async () => {
      try {
        await leaveGroup(g.group.id, me);
        await refresh();
        router.back();
      } catch {
        setError('Necesitas internet.');
      }
    });

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="subtitle" style={{ flexShrink: 1 }}>
            {g.group.name}
          </T>
          {g.group.is_archived ? <Chip label="Archivado" /> : null}
        </Row>
        {settled ? (
          <Row gap={6}>
            <Chip label="Al corriente" tone="positive" icon="checkmark" />
          </Row>
        ) : (
          <View style={{ gap: 2 }}>
            <T variant="label">{g.mine.teDeben > 0 ? 'Te deben' : 'Debes'}</T>
            <Money
              cents={g.mine.teDeben > 0 ? g.mine.teDeben : g.mine.debes}
              size={fontSize.xxl}
              weight="800"
              style={g.mine.debes > 0 ? { color: colors.owed } : undefined}
            />
          </View>
        )}
        {!g.group.is_archived ? (
          <Button
            title="Agregar gasto"
            icon="add"
            onPress={() =>
              router.push({ pathname: '/compartidos/gasto', params: { group: g.group.id } })
            }
          />
        ) : null}
      </Card>

      {mine.length + others.length > 0 ? (
        <>
          <SectionTitle>Quién debe a quién</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {mine.map((d, i) => (
              <View key={`m${d.other}`}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={d.owesMe ? `${name(d.other)} te debe` : `Le debes a ${name(d.other)}`}
                  right={
                    <Row gap={spacing.sm}>
                      <Money cents={d.amount} />
                      <Button
                        title="Liquidar"
                        small
                        variant="secondary"
                        onPress={() =>
                          router.push({
                            pathname: '/compartidos/liquidar',
                            params: {
                              group: g.group.id,
                              from: d.owesMe ? d.other : me,
                              to: d.owesMe ? me : d.other,
                              amount: String(d.amount),
                            },
                          })
                        }
                      />
                    </Row>
                  }
                />
              </View>
            ))}
            {others.map((d, i) => (
              <View key={`o${d.from}${d.to}`}>
                {i + mine.length > 0 ? <Divider /> : null}
                <ListItem
                  title={`${name(d.from)} le debe a ${name(d.to)}`}
                  right={<Money cents={d.amount} />}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle>Personas</SectionTitle>
      <Card style={{ gap: spacing.md }}>
        <T>{g.members.map((m) => (m.user_id === me ? 'Tú' : m.display_name)).join(', ')}</T>
        {!g.group.is_archived ? (
          <>
            <Divider />
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ gap: 2 }}>
                <T variant="label">Código</T>
                <T
                  style={{ fontSize: fontSize.lg, fontWeight: '800', letterSpacing: 1 }}
                  accessibilityLabel={`Código ${g.group.invite_code.split('').join(' ')}`}
                >
                  {code}
                </T>
              </View>
              <Button title="Invitar" icon="share-outline" small onPress={invite} />
            </Row>
          </>
        ) : null}
      </Card>

      {summary && summary.count > 0 ? (
        <>
          <SectionTitle>Resumen</SectionTitle>
          <Card style={{ gap: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontWeight: '700' }}>Total</T>
              <Money cents={summary.total} weight="700" />
            </Row>
            <Divider />
            <T variant="label">Quién pagó</T>
            {summary.byPayer.map((p) => (
              <Row key={p.userId} style={{ justifyContent: 'space-between' }}>
                <T>{name(p.userId)}</T>
                <Money cents={p.amount} />
              </Row>
            ))}
            <Divider />
            <T variant="label">En qué</T>
            {summary.byCategory.map((c) => (
              <Row key={c.categorySlug ?? '-'} style={{ justifyContent: 'space-between' }}>
                <T>{catName(c.categorySlug)}</T>
                <Money cents={c.amount} />
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      {moves.length > 0 ? (
        <>
          <SectionTitle>Movimientos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {shown.map((m, i) => (
              <View key={m.id}>
                {i > 0 ? <Divider /> : null}
                {m.kind === 'gasto' ? (
                  <ListItem
                    title={m.e.description}
                    subtitle={`${formatShortDate(m.e.date)} · pagó ${name(m.e.paidBy)}`}
                    right={
                      <Row gap={4}>
                        <Money cents={m.e.amount} />
                        <IconButton
                          icon="trash-outline"
                          label="Borrar gasto"
                          color={colors.textMuted}
                          onPress={() =>
                            confirm('¿Borrar gasto?', 'Se borra para todos.', 'Borrar', () => {
                              deleteSharedExpense(m.e.id).catch(() => undefined);
                            })
                          }
                        />
                      </Row>
                    }
                  />
                ) : (
                  <ListItem
                    title={`${name(m.s.fromUser)} le pagó a ${name(m.s.toUser)}`}
                    subtitle={formatShortDate(m.s.date)}
                    right={
                      <Row gap={4}>
                        <Money cents={m.s.amount} />
                        <IconButton
                          icon="trash-outline"
                          label="Borrar pago"
                          color={colors.textMuted}
                          onPress={() =>
                            confirm('¿Borrar pago?', 'Se borra para todos.', 'Borrar', () => {
                              deleteSettlement(m.s.id).catch(() => undefined);
                            })
                          }
                        />
                      </Row>
                    }
                  />
                )}
              </View>
            ))}
          </Card>
          {!isPro && moves.length > FREE_HISTORY ? (
            <ProLocked feature="compartidasPro" compact body="Ve todo el historial y el resumen." />
          ) : null}
        </>
      ) : null}

      <Button
        title={g.group.is_archived ? 'Desarchivar' : 'Archivar'}
        icon="archive-outline"
        variant="ghost"
        onPress={archive}
      />
      {settled ? (
        <Button title="Salir del grupo" icon="exit-outline" variant="ghost" onPress={leave} />
      ) : (
        <T variant="caption" align="center">
          Para salir, primero queden a mano.
        </T>
      )}
    </Screen>
  );
}
