import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { Button, Card, Divider, EmptyState, Icon, ListItem, Screen, T } from '@/components/ui';
import { useGroups, useTemplates } from '@/features/data/queries';
import { totalOf } from '@/lib/finance';

export default function GruposScreen() {
  const router = useRouter();
  const groups = useGroups();
  const templates = useTemplates();
  if (!groups.data || !templates.data) return <LoadState />;
  return (
    <Screen edges={[]}>
      <T variant="caption">
        Junta varios gastos en una sola fila de Inicio. Ej. &quot;Servicios hogar&quot; = luz + agua
        + internet.
      </T>
      <Button
        title="Nuevo grupo"
        icon="add"
        onPress={() => router.push({ pathname: '/config/grupo/[id]', params: { id: 'nuevo' } })}
      />
      <Card style={{ paddingVertical: 0 }}>
        {groups.data.length === 0 ? (
          <EmptyState icon="albums" title="Aún no tienes grupos" />
        ) : (
          groups.data.map((g, i) => {
            const members = templates.data.filter((t) => t.group_id === g.id && t.is_active);
            return (
              <View key={g.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={g.name}
                  subtitle={members.map((m) => m.name).join(', ') || 'Sin gastos'}
                  left={<Icon name="albums" />}
                  right={<Money cents={totalOf(members)} />}
                  onPress={() =>
                    router.push({ pathname: '/config/grupo/[id]', params: { id: g.id } })
                  }
                  chevron
                />
              </View>
            );
          })
        )}
      </Card>
    </Screen>
  );
}
