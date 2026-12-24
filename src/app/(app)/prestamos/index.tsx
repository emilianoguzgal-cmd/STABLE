import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useLoans } from '@/features/loans/hooks';
import { useShared } from '@/features/shared/hooks';
import { formatShortDate, loanBalance, loansByPerson, loanStatus } from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

/** Préstamos: lo que te deben y lo que debes, por persona. */
export default function Prestamos() {
  const router = useRouter();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const state = useLoans();
  const shared = useShared();
  if (state.loading) return <LoadState />;
  const groupsWithBalance = shared.groups.filter((g) => g.mine.teDeben + g.mine.debes > 0);
  const people = loansByPerson(state.loans, state.payments);

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <Card>
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label">Te deben</T>
            <Money cents={state.teDeben} size={fontSize.xl} weight="800" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label">Debes</T>
            <Money
              cents={state.debes}
              size={fontSize.xl}
              weight="800"
              style={state.debes > 0 ? { color: colors.owed } : undefined}
            />
          </View>
        </Row>
      </Card>
      <Button title="Nuevo préstamo" icon="add" onPress={() => router.push('/prestamos/nuevo')} />

      {people.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="Sin préstamos"
          body="Anota lo que prestas o te prestan. No cuenta como gasto ni ingreso."
        />
      ) : (
        people.map((g) => (
          <View key={g.person} style={{ gap: spacing.sm }}>
            <SectionTitle
              right={
                <T variant="caption">
                  {g.teDeben > 0 ? 'Te debe' : g.debes > 0 ? 'Le debes' : 'Al corriente'}
                </T>
              }
            >
              {g.person}
            </SectionTitle>
            <Card style={{ paddingVertical: 0 }}>
              {g.loans.map((l, i) => {
                const status = loanStatus(l, state.payments, cs.today);
                const balance = loanBalance(l, state.payments);
                const kind = l.direction === 'le_preste' ? 'Le prestaste' : 'Te prestó';
                return (
                  <View key={l.id}>
                    {i > 0 ? <Divider /> : null}
                    <ListItem
                      title={kind}
                      subtitle={
                        l.dueDate && status !== 'pagado'
                          ? `${formatShortDate(l.date)} · paga el ${formatShortDate(l.dueDate)}`
                          : formatShortDate(l.date)
                      }
                      right={
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          <Money cents={status === 'pagado' ? l.amount : balance} />
                          {status === 'pagado' ? (
                            <Chip label="Pagado" tone="positive" icon="checkmark" />
                          ) : status === 'vencido' ? (
                            <Chip label="Vencido" tone="danger" icon="alert-circle" />
                          ) : balance < l.amount ? (
                            <Chip label="Falta" tone="neutral" />
                          ) : null}
                        </View>
                      }
                      onPress={() =>
                        router.push({ pathname: '/prestamos/[id]', params: { id: l.id } })
                      }
                      chevron
                    />
                  </View>
                );
              })}
            </Card>
          </View>
        ))
      )}

      {groupsWithBalance.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle>Grupos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {groupsWithBalance.map((g, i) => (
              <View key={g.group.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={g.group.name}
                  subtitle={g.mine.teDeben > 0 ? 'Te deben' : 'Debes'}
                  right={<Money cents={g.mine.teDeben > 0 ? g.mine.teDeben : g.mine.debes} />}
                  onPress={() =>
                    router.push({ pathname: '/compartidos/[id]', params: { id: g.group.id } })
                  }
                  chevron
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
