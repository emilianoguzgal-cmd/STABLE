import { Pressable, Text, View } from 'react-native';

import type { Category } from '@/features/data/mappers';
import { radius, spacing, useTheme } from '@/theme';

import { CategoryIcon } from './ui';

/** Cuadrícula de categorías (tocar = elegir). Oculta las categorías ocultas. */
export function CategoryGrid({
  categories,
  selectedId,
  onSelect,
  includeSystem = true,
  disabled,
}: {
  categories: readonly Category[];
  selectedId?: string | null;
  onSelect: (c: Category) => void;
  includeSystem?: boolean;
  /** Se ve apagada (ej. mientras falta el monto) */
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const visible = categories.filter((c) => !c.is_hidden && (includeSystem || !c.is_system));
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: 4,
        rowGap: spacing.sm,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {visible.map((c) => {
        const selected = c.id === selectedId;
        return (
          <Pressable
            key={c.id}
            onPress={() => onSelect(c)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={c.name}
            accessibilityState={{ selected, disabled: !!disabled }}
            style={({ pressed }) => ({
              width: '23.5%',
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
              borderColor: colors.link,
            })}
          >
            <CategoryIcon icon={c.icon} color={c.color} size={44} />
            <Text
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ color: colors.text, fontSize: 12, letterSpacing: -0.2, textAlign: 'center' }}
            >
              {c.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
