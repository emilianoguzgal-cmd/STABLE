import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import {
  Banner,
  Button,
  Card,
  CategoryIcon,
  Chip,
  Divider,
  Field,
  Row,
  Screen,
  SectionTitle,
  T,
  type IconName,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import type { Category } from '@/features/data/mappers';
import { createCategory, updateCategory } from '@/features/data/mutations';
import { useCategories } from '@/features/data/queries';
import { radius, spacing, useTheme } from '@/theme';
import { categoryColorNames, categoryColors } from '@/theme/colors';
import { ProLocked } from '@/components/ProLocked';
import { FREE_CATEGORY_ICONS, ICON_NAMES, PRO_CATEGORY_ICONS } from '@/features/data/categoryIcons';
import { useHasFeature } from '@/lib/plan';

function IconGrid({
  value,
  color,
  onChange,
}: {
  value: string;
  color: string;
  onChange: (icon: IconName) => void;
}) {
  const { colors } = useTheme();
  const isPro = useHasFeature('temas');
  const icons = isPro ? PRO_CATEGORY_ICONS : FREE_CATEGORY_ICONS;
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      {icons.map((i) => (
        <Pressable
          key={i}
          onPress={() => onChange(i)}
          accessibilityRole="radio"
          accessibilityLabel={ICON_NAMES[i] ?? 'Ícono'}
          accessibilityState={{ selected: i === value }}
          style={{
            opacity: i === value ? 1 : 0.45,
            minWidth: 44,
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            // El elegido también lleva borde (no solo se ve más fuerte)
            borderRadius: radius.pill,
            borderWidth: i === value ? 2 : 0,
            borderColor: colors.link,
          }}
        >
          <CategoryIcon icon={i} color={color} />
        </Pressable>
      ))}
    </Row>
  );
}

function ColorRow({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {categoryColors.map((c) => (
        <Pressable
          key={c}
          onPress={() => onChange(c)}
          accessibilityRole="radio"
          accessibilityLabel={categoryColorNames[c]}
          accessibilityState={{ selected: c === value }}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: radius.pill,
              backgroundColor: c,
              borderWidth: c === value ? 3 : 0,
              borderColor: colors.text,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* El color no es la única señal: el elegido lleva palomita */}
            {c === value ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export default function CategoriasScreen() {
  const categories = useCategories();
  const userId = useUserId();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(categoryColors[0]);
  const [newIcon, setNewIcon] = useState<IconName>('pricetag');
  const [error, setError] = useState<string | null>(null);

  if (!categories.data) return <LoadState />;

  const refresh = () => qc.invalidateQueries();

  const add = async () => {
    if (newName.trim() === '') {
      setError('Escribe el nombre de la categoría.');
      return;
    }
    setError(null);
    try {
      await createCategory({ userId, name: newName, color: newColor, icon: newIcon });
      setNewName('');
      await refresh();
    } catch {
      setError('No pudimos crear la categoría.');
    }
  };

  return (
    <Screen edges={[]}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.md }}>
        <T variant="subtitle">Nueva categoría</T>
        <Field placeholder="Mascotas, regalos…" value={newName} onChangeText={setNewName} />
        <IconGrid value={newIcon} color={newColor} onChange={setNewIcon} />
        <ColorRow value={newColor} onChange={setNewColor} />
        <Button title="Crear" icon="add" onPress={add} />
      </Card>

      <SectionTitle>Tus categorías</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        {categories.data.map((c, i) => (
          <View key={c.id}>
            {i > 0 ? <Divider /> : null}
            <CategoryRow
              category={c}
              open={editing === c.id}
              onToggle={() => setEditing(editing === c.id ? null : c.id)}
              onChanged={refresh}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function CategoryRow({
  category,
  open,
  onToggle,
  onChanged,
}: {
  category: Category;
  open: boolean;
  onToggle: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const { colors } = useTheme();
  const isPro = useHasFeature('temas');
  const [name, setName] = useState(category.name);
  const patch = async (p: Parameters<typeof updateCategory>[1]) => {
    await updateCategory(category.id, p);
    await onChanged();
  };
  return (
    <View style={{ paddingVertical: spacing.md, gap: spacing.md }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`Editar ${category.name}`}
      >
        <Row>
          <CategoryIcon icon={category.icon} color={category.color} />
          <T style={{ flex: 1, fontWeight: '600', opacity: category.is_hidden ? 0.5 : 1 }}>
            {category.name}
          </T>
          {category.is_system ? <Chip label="Sistema" /> : null}
          {category.is_hidden ? <Chip label="Oculta" icon="eye-off" /> : null}
        </Row>
      </Pressable>
      {open ? (
        <View style={{ gap: spacing.md }}>
          {!category.is_system ? (
            <Row>
              <View style={{ flex: 1 }}>
                <Field value={name} onChangeText={setName} accessibilityLabel="Nombre" />
              </View>
              <Button
                title="Renombrar"
                small
                variant="secondary"
                onPress={() => name.trim() && patch({ name: name.trim() })}
              />
            </Row>
          ) : null}
          <ColorRow value={category.color} onChange={(color) => patch({ color })} />
          {isPro ? (
            <IconGrid
              value={category.icon}
              color={category.color}
              onChange={(icon) => patch({ icon })}
            />
          ) : (
            <ProLocked
              feature="temas"
              compact
              body="Con Pro cambias el ícono de cualquier categoría."
            />
          )}
          {!category.is_system ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <T>Ocultar al registrar gastos</T>
              <Switch
                value={category.is_hidden}
                onValueChange={(v) => patch({ is_hidden: v })}
                trackColor={{ true: colors.link, false: colors.inputBorder }}
              />
            </Row>
          ) : (
            <T variant="caption">
              Esta categoría la usa STABL para los recargos; no se puede ocultar.
            </T>
          )}
        </View>
      ) : null}
    </View>
  );
}
