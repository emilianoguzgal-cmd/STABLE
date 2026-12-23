import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon, T } from '@/components/ui';
import { useHasFeature } from '@/lib/plan';
import { ACCENTS, ACCENT_IDS, radius, spacing, useTheme } from '@/theme';

/** Temas de color (Pro). Sin Pro solo se ve celeste y tocar otro lleva a Planes. */
export function AccentPicker() {
  const router = useRouter();
  const { colors, isDark, accent, setAccent } = useTheme();
  const isPro = useHasFeature('temas');
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {ACCENT_IDS.map((id) => {
        const a = ACCENTS[id];
        const selected = accent === id;
        const locked = !isPro && id !== 'celeste';
        return (
          <Pressable
            key={id}
            onPress={() =>
              locked ? router.push({ pathname: '/pro', params: { de: 'temas' } }) : setAccent(id)
            }
            accessibilityRole="radio"
            accessibilityLabel={`Tema ${a.name}${locked ? ', Pro' : ''}`}
            accessibilityState={{ selected }}
            style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: spacing.xs }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.pill,
                backgroundColor: (isDark ? a.dark : a.light).primary,
                borderWidth: selected ? 3 : 0,
                borderColor: colors.text,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selected ? <Icon name="checkmark" size={20} color={colors.primaryText} /> : null}
              {locked ? <Icon name="lock-closed" size={16} color={colors.primaryText} /> : null}
            </View>
            <T variant="caption" style={{ fontWeight: selected ? '700' : '400' }}>
              {a.name}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
