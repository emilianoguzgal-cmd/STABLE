import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { ProLocked } from '@/components/ProLocked';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  Divider,
  EmptyState,
  ListItem,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { useShared } from '@/features/shared/hooks';
import { spacing, useTheme } from '@/theme';

/** Tus grupos compartidos (casa, viaje, pareja). */
export default function Compartidos() {
  const router = useRouter();
  const { colors } = useTheme();
  const shared = useShared();
  if (shared.loading) return <LoadState />;
  const active = shared.groups.filter((g) => !g.group.is_archived);
  const archived = shared.groups.filter((g) => g.group.is_archived);

  const row = (g: (typeof shared.groups)[number], i: number) => (
    <View key={g.group.id}>
      {i > 0 ? <Divider /> : null}
      <ListItem
        title={g.group.name}
        subtitle={`${g.members.length} ${g.members.length === 1 ? 'persona' : 'personas'}`}
        left={<CategoryIcon icon="people" color={colors.primary} />}
        right={
          g.mine.teDeben > 0 ? (
            <View style={{ alignItems: 'flex-end' }}>
              <T variant="caption">Te deben</T>
              <Money cents={g.mine.teDeben} />
            </View>
          ) : g.mine.debes > 0 ? (
            <View style={{ alignItems: 'flex-end' }}>
              <T variant="caption">Debes</T>
              <Money cents={g.mine.debes} style={{ color: colors.owed }} />
            </View>
          ) : (
            <Chip label="Al corriente" tone="positive" icon="checkmark" />
          )
        }
        onPress={() => router.push({ pathname: '/compartidos/[id]', params: { id: g.group.id } })}
        chevron
      />
    </View>
  );

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      {shared.groups.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="Gastos en grupo"
          body="Casa, viaje o pareja: anoten quién pagó y la app calcula quién debe a quién."
        />
      ) : null}
      {active.length > 0 ? <Card style={{ paddingVertical: 0 }}>{active.map(row)}</Card> : null}

      {shared.canAdd ? (
        <Row>
          <View style={{ flex: 1 }}>
            <Button
              title="Nuevo grupo"
              icon="add"
              onPress={() => router.push('/compartidos/nuevo')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title="Tengo código"
              variant="secondary"
              onPress={() => router.push('/compartidos/unirse')}
            />
          </View>
        </Row>
      ) : (
        <ProLocked
          feature="compartidasPro"
          body="Con el plan gratis tienes 1 grupo activo. Archiva uno o pásate a Pro."
        />
      )}

      {archived.length > 0 ? (
        <>
          <T variant="label">Archivados</T>
          <Card style={{ paddingVertical: 0 }}>{archived.map(row)}</Card>
        </>
      ) : null}
    </Screen>
  );
}
