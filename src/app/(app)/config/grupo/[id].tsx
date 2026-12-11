import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { Banner, Button, Card, Divider, Field, ListItem, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import type { GroupRow, TemplateRow } from '@/features/data/mappers';
import { deleteGroup, saveGroup } from '@/features/data/mutations';
import { useGroups, useTemplates } from '@/features/data/queries';
import { useTheme } from '@/theme';

export default function GroupEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groups = useGroups();
  const templates = useTemplates();
  if (!groups.data || !templates.data) return <LoadState />;
  const group = id === 'nuevo' ? undefined : groups.data.find((g) => g.id === id);
  if (id !== 'nuevo' && !group) return <LoadState />;
  return (
    <Editor
      key={id}
      group={group}
      fixed={templates.data.filter((t) => t.kind !== 'variable' && t.is_active)}
      groups={groups.data}
    />
  );
}

function Editor({
  group,
  fixed,
  groups,
}: {
  group: GroupRow | undefined;
  fixed: TemplateRow[];
  groups: GroupRow[];
}) {
  const router = useRouter();
  const userId = useUserId();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [name, setName] = useState(group?.name ?? '');
  const [selected, setSelected] = useState<string[]>(
    group ? fixed.filter((t) => t.group_id === group.id).map((t) => t.id) : [],
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (name.trim() === '') {
      setError('Ponle nombre al grupo.');
      return;
    }
    if (selected.length < 2) {
      setError('Elige al menos 2 gastos para el grupo.');
      return;
    }
    setBusy(true);
    try {
      await saveGroup({ userId, groupId: group?.id, name, templateIds: selected });
      await qc.invalidateQueries();
      router.back();
    } catch {
      setError('No pudimos guardar el grupo.');
      setBusy(false);
    }
  };

  const undo = () => {
    if (!group) return;
    Alert.alert('¿Deshacer el grupo?', 'Los gastos se quedan, solo vuelven a verse por separado.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Deshacer',
        style: 'destructive',
        onPress: async () => {
          await deleteGroup(group.id);
          await qc.invalidateQueries();
          router.back();
        },
      },
    ]);
  };

  const otherGroup = (t: TemplateRow) =>
    t.group_id && t.group_id !== group?.id ? groups.find((g) => g.id === t.group_id)?.name : null;

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: group ? group.name : 'Nuevo grupo' }} />
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Nombre del grupo"
        placeholder="Servicios hogar"
        value={name}
        onChangeText={setName}
      />
      <T variant="label">Gastos en el grupo</T>
      <Card style={{ paddingVertical: 0 }}>
        {fixed.length === 0 ? (
          <T style={{ paddingVertical: 16 }}>Primero agrega gastos fijos.</T>
        ) : (
          fixed.map((t, i) => {
            const on = selected.includes(t.id);
            const other = otherGroup(t);
            return (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={t.name}
                  subtitle={other ? `Ahora en "${other}" (se moverá)` : undefined}
                  right={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Money cents={t.amount} tone="muted" />
                      <Switch
                        value={on}
                        onValueChange={(v) =>
                          setSelected((s) => (v ? [...s, t.id] : s.filter((x) => x !== t.id)))
                        }
                        trackColor={{ true: colors.link, false: colors.inputBorder }}
                        accessibilityLabel={`Incluir ${t.name}`}
                      />
                    </View>
                  }
                />
              </View>
            );
          })
        )}
      </Card>
      <Button title="Guardar grupo" onPress={save} loading={busy} />
      {group ? (
        <Button title="Deshacer grupo" variant="danger" icon="git-branch" onPress={undo} />
      ) : null}
    </Screen>
  );
}
