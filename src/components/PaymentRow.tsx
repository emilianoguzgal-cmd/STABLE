import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useMoneySpoken } from '@/features/privacy';
import { dueChip, formatShortDate } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { radius, spacing, useTheme } from '@/theme';

import { Money } from './Money';
import { Chip, IconButton, T } from './ui';

/** Fila de próximo pago con chip (Hoy / En N días / Vencido). Se paga con ✓ o deslizando. */
export function PaymentRow({
  title,
  subtitle,
  amount,
  date,
  today,
  left,
  onPress,
  onSwipePaid,
  extra,
  approx,
  chevron,
}: {
  title: string;
  subtitle?: string;
  amount: Cents;
  date: string;
  today: string;
  left?: ReactNode;
  onPress: () => void;
  /** Si no se pasa, la fila no se puede deslizar (ej. grupos) */
  onSwipePaid?: () => void;
  extra?: ReactNode;
  /** Monto estimado (recibo variable) */
  approx?: boolean;
  /** Muestra ">" en el lugar del ✓: la fila abre otra pantalla (grupos) */
  chevron?: boolean;
}) {
  const { colors } = useTheme();
  const spoken = useMoneySpoken();
  const chip = dueChip(date, today);
  // VoiceOver: nombre, monto y cuándo (la etiqueta de la fila tapa la de cada parte)
  const label = `${title}, ${spoken(amount)}${approx ? ' aproximadamente' : ''}, ${chip.label}`;
  const body = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingLeft: spacing.lg,
        paddingRight: onSwipePaid || chevron ? spacing.xs : spacing.lg,
        backgroundColor: pressed ? colors.cardAlt : colors.card,
      })}
    >
      {left}
      <View style={{ flex: 1, gap: 3 }}>
        <T numberOfLines={2} style={{ fontWeight: '600' }}>
          {title}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {/* El aviso solo cuando importa (Hoy, Mañana, Vencido); si no, basta la fecha */}
          {chip.tone !== 'neutral' ? (
            <Chip
              label={chip.label}
              tone={chip.tone}
              icon={chip.tone === 'danger' ? 'alert-circle' : 'time'}
            />
          ) : null}
          <T variant="caption">{subtitle ?? formatShortDate(date)}</T>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Money cents={amount} approx={approx} />
        {extra}
      </View>
    </Pressable>
  );
  if (!onSwipePaid)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card }}>
        {body}
        {chevron ? (
          <Pressable
            onPress={onPress}
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: spacing.sm,
            }}
          >
            <Ionicons name="chevron-forward" size={26} color={colors.link} />
          </Pressable>
        ) : null}
      </View>
    );
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card }}>
      {body}
      <IconButton
        icon="checkmark-circle-outline"
        label={`Marcar ${title} como pagado`}
        size={30}
        color={colors.link}
        onPress={onSwipePaid}
        style={{ marginRight: spacing.sm }}
      />
    </View>
  );
  return (
    <ReanimatedSwipeable
      friction={1.5}
      leftThreshold={80}
      overshootLeft={false}
      onSwipeableOpen={() => onSwipePaid()}
      renderLeftActions={() => (
        <View
          style={{
            backgroundColor: colors.positive,
            justifyContent: 'center',
            paddingHorizontal: spacing.xl,
            borderRadius: radius.sm,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Ionicons name="checkmark-circle" size={22} color={colors.card} />
          <Text style={{ color: colors.card, fontWeight: '800' }}>Pagado</Text>
        </View>
      )}
    >
      {content}
    </ReanimatedSwipeable>
  );
}
