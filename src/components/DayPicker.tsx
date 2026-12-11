import { useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

import { radius, spacing, touch, useTheme } from '@/theme';

import { T } from './ui';

/** Selector horizontal de día del mes (1–31). */
export function DayPicker({
  value,
  onChange,
  label,
  max = 31,
}: {
  value: number;
  onChange: (day: number) => void;
  label?: string;
  max?: number;
}) {
  const { colors } = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const days = Array.from({ length: max }, (_, i) => i + 1);
  return (
    <>
      {label ? <T variant="label">{label}</T> : null}
      <ScrollView
        ref={scroll}
        // Al abrir, el día elegido queda a la vista
        onLayout={() =>
          scroll.current?.scrollTo({ x: Math.max(0, value - 3) * (touch + 6), animated: false })
        }
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
      >
        {days.map((d) => {
          const selected = d === value;
          return (
            <Pressable
              key={d}
              onPress={() => onChange(d)}
              accessibilityRole="radio"
              accessibilityLabel={`Día ${d}`}
              accessibilityState={{ selected }}
              style={{
                width: touch,
                height: touch,
                borderRadius: radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? colors.primary : colors.card,
                borderWidth: 1,
                borderColor: selected ? colors.primary : colors.inputBorder,
                marginVertical: spacing.xs,
              }}
            >
              <Text
                style={{ color: selected ? colors.primaryText : colors.text, fontWeight: '700' }}
              >
                {d}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}
