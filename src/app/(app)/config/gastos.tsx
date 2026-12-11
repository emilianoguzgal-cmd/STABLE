import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  Divider,
  EmptyState,
  ListItem,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useCategories, useGroups, useProfile, useTemplates } from '@/features/data/queries';
import { FREQUENCY_LABELS } from '@/lib/finance';
import { spacing } from '@/theme';

export default function GastosScreen() {
  const router = useRouter();
  const templates = useTemplates();
  const categories = useCategories();
  const groups = useGroups();
  const profile = useProfile();
  if (!templates.data || !categories.data || !groups.data || !profile.data) return <LoadState />;

  const active = templates.data.filter((t) => t.is_active);
  const fixed = active.filter((t) => t.kind !== 'variable');
  const variable = active.filter((t) => t.kind === 'variable');
  const cat = (id: string | null) => categories.data.find((c) => c.id === id);
  const groupName = (id: string | null) => groups.data.find((g) => g.id === id)?.name;
  const noun = profile.data.period_type === 'quincenal' ? 'quincena' : 'mes';

  return (
    <Screen edges={[]}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button
          title="Nuevo fijo"
          icon="add"
          style={{ flex: 1 }}
          onPress={() =>
            router.push({ pathname: '/config/gasto/[id]', params: { id: 'nuevo', kind: 'fijo' } })
          }
        />
        <Button
          title="Nuevo variable"
          icon="add"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() =>
            router.push({
              pathname: '/config/gasto/[id]',
              params: { id: 'nuevo', kind: 'variable' },
            })
          }
        />
      </View>
      <Button
        title="Grupos de gastos"
        variant="ghost"
        icon="albums"
        onPress={() => router.push('/config/grupos')}
      />

      <SectionTitle>Fijos ({fixed.length})</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        {fixed.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="Sin gastos fijos"
            body="Renta, luz, internet… lo que pagas seguido."
          />
        ) : (
          fixed.map((t, i) => {
            const c = cat(t.category_id);
            const g = groupName(t.group_id);
            return (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={t.name}
                  subtitle={`${t.kind === 'recibo' ? 'Recibo variable · ' : ''}${t.frequency ? FREQUENCY_LABELS[t.frequency] : ''}${
                    t.frequency === 'cada_n_meses' ? ` (${t.every_n_months})` : ''
                  } · día ${t.due_day ?? ''}${t.is_autopay ? ' · domiciliado' : ''}`}
                  left={c ? <CategoryIcon icon={c.icon} color={c.color} /> : undefined}
                  right={
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Money cents={t.amount} />
                      {g ? <Chip label={g} tone="primary" icon="albums" /> : null}
                    </View>
                  }
                  onPress={() =>
                    router.push({ pathname: '/config/gasto/[id]', params: { id: t.id } })
                  }
                  chevron
                />
              </View>
            );
          })
        )}
      </Card>

      <SectionTitle>Variables con presupuesto ({variable.length})</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        {variable.length === 0 ? (
          <EmptyState icon="cart" title="Sin presupuestos" body="Súper, gasolina, comida fuera…" />
        ) : (
          variable.map((t, i) => {
            const c = cat(t.category_id);
            return (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={t.name}
                  subtitle={`Presupuesto por ${noun}`}
                  left={c ? <CategoryIcon icon={c.icon} color={c.color} /> : undefined}
                  right={<Money cents={t.amount} />}
                  onPress={() =>
                    router.push({ pathname: '/config/gasto/[id]', params: { id: t.id } })
                  }
                  chevron
                />
              </View>
            );
          })
        )}
      </Card>
      <T variant="caption">
        Los fijos crean un pago pendiente cada vez que vencen. Los variables apartan su presupuesto
        en cada {noun} y se van consumiendo con lo que registras.
      </T>
    </Screen>
  );
}
