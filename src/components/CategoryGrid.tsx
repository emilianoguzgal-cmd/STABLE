import { Pressable, Text, View } from 'react-native';

import type { Category } from '@/features/data/mappers';
import { fontSize, radius, spacing, useTheme } from '@/theme';

import { CategoryIcon } from './ui';

/** Cuadrícula de categorías (tocar = elegir). Oculta las categorías ocultas. */
export function CategoryGrid({
  categories,
  selectedId,
  onSelect,
  includeSystem = true,
}: {
  categories: readonly Category[];
  selectedId?: string | null;
  onSelect: (c: Category) => void;
  includeSystem?: boolean;
}) {
  const { colors } = useTheme();
  const visible = categories.filter((c) => !c.is_hidden && (includeSystem || !c.is_system));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {visible.map((c) => {
        const selected = c.id === selectedId;
        return (
          <Pressable
            key={c.id}
            onPress={() => onSelect(c)}
            accessibilityRole="button"
            accessibilityLabel={c.name}
            accessibilityState={{ selected }}
            style={({ pressed }) => ({
              width: '23%',
              alignItems: 'center',
              gap: 4,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: selected
                ? colors.primarySoft
                : pressed
                  ? colors.cardAlt
                  : 'transparent',
              borderWidth: selected ? 1 : 0,
              borderColor: colors.primary,
            })}
          >
            <CategoryIcon icon={c.icon} color={c.color} size={44} />
            <Text
              numberOfLines={2}
              style={{ color: colors.text, fontSize: fontSize.xs, textAlign: 'center' }}
            >
              {c.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
