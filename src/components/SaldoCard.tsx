import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { formatWeekdayDay, type PeriodSummary } from '@/lib/finance';
import { usePrivacy } from '@/features/privacy';
import { brand } from '@/theme/colors';
import { fontSize, radius, spacing } from '@/theme';

import { Money } from './Money';
import { T } from './ui';

/** Tarjeta celeste: Saldo libre y "≈ $X por día hasta el DÍA". Tocarla oculta los montos. */
export function SaldoCard({
  summary,
  periodEnd,
  onPress,
}: {
  summary: PeriodSummary;
  periodEnd: string;
  onPress?: () => void;
}) {
  const { hidden, toggle } = usePrivacy();
  const negative = summary.saldoLibre < 0;
  return (
    <Pressable
      onPress={onPress ?? toggle}
      accessibilityRole="button"
      accessibilityLabel={hidden ? 'Mostrar montos' : 'Ocultar montos'}
      style={({ pressed }) => ({
        backgroundColor: brand.celeste,
        borderRadius: radius.xl,
        padding: spacing.xl,
        gap: spacing.sm,
        opacity: pressed ? 0.92 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T style={{ color: brand.ink, fontWeight: '700' }}>Saldo libre</T>
        <Ionicons name={hidden ? 'eye-off' : 'eye'} size={18} color={brand.ink} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {negative && !hidden ? <Ionicons name="warning" size={28} color={brand.ink} /> : null}
        <Money
          cents={summary.saldoLibre}
          size={fontSize.hero + 4}
          weight="800"
          style={{ color: brand.ink }}
        />
      </View>
      {negative ? (
        <T style={{ color: brand.ink }}>
          Te faltan para cubrir lo comprometido. Revisa qué puede esperar.
        </T>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <T style={{ color: brand.ink }}>≈</T>
          <Money
            cents={summary.perDay}
            size={fontSize.md}
            weight="700"
            style={{ color: brand.ink }}
          />
          <T style={{ color: brand.ink }}>por día hasta el {formatWeekdayDay(periodEnd)}</T>
        </View>
      )}
    </Pressable>
  );
}
