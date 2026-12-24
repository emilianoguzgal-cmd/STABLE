import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';

import { formatMoney, spokenMoney, type Cents } from '@/lib/money';
import { usePrivacy } from '@/features/privacy';
import { fontSize as fs, useTheme } from '@/theme';

/**
 * Muestra un monto en formato $1,234. Respeta el modo "ocultar montos".
 * El color nunca va solo: los negativos llevan signo y, si se pide, ícono.
 */
export function Money({
  cents,
  size = fs.md,
  weight = '700',
  tone = 'default',
  signed,
  showIcon,
  fit,
  approx,
  style,
}: {
  cents: Cents;
  size?: number;
  weight?: TextStyle['fontWeight'];
  tone?: 'default' | 'auto' | 'muted' | 'inverse';
  signed?: boolean;
  showIcon?: boolean;
  /** Se encoge para caber en una línea (pantallas chicas o montos largos) */
  fit?: boolean;
  /** Monto estimado (recibos variables): se muestra con ≈ y se lee "estimado" */
  approx?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  const { hidden } = usePrivacy();
  let color = colors.text;
  if (tone === 'muted') color = colors.textMuted;
  if (tone === 'inverse') color = '#FFFFFF';
  if (tone === 'auto' && !hidden)
    color = cents < 0 ? colors.danger : cents > 0 ? colors.positive : colors.text;
  const value = hidden ? '$ •••' : formatMoney(cents, { signed });
  const text = approx && !hidden ? `≈ ${value}` : value;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
      {showIcon && !hidden && cents < 0 ? (
        <Ionicons name="alert-circle" size={size * 0.8} color={color} />
      ) : null}
      <Text
        numberOfLines={1}
        // Con letra grande el monto se encoge para caber en vez de cortarse
        adjustsFontSizeToFit={fit ?? true}
        minimumFontScale={fit ? 0.6 : 0.5}
        accessibilityLabel={
          hidden
            ? 'Monto oculto'
            : approx
              ? `${spokenMoney(cents, { signed })} aproximadamente`
              : spokenMoney(cents, { signed })
        }
        style={[
          {
            flexShrink: 1,
            fontSize: size,
            fontWeight: weight,
            color,
            fontVariant: ['tabular-nums'],
          },
          style,
        ]}
      >
        {text}
      </Text>
    </View>
  );
}
