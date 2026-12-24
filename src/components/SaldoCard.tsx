import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatWeekdayDay, type PeriodSummary } from '@/lib/finance';
import { useMoneySpoken, useMoneyText, usePrivacy } from '@/features/privacy';
import { fontSize, radius, spacing, useTheme } from '@/theme';

import { Money } from './Money';
import { T } from './ui';

/** Tarjeta principal: Saldo libre y "≈ $X por día hasta el DÍA". Tocarla oculta los montos. */
export function SaldoCard({
  summary,
  periodEnd,
  onPress,
  footer,
  children,
}: {
  summary: PeriodSummary;
  periodEnd: string;
  onPress?: () => void;
  /** Pie de la tarjeta (En tu cuenta / Por pagar), debajo de la barra */
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const { colors, isDark } = useTheme();
  const { hidden, toggle } = usePrivacy();
  const money = useMoneyText();
  const spoken = useMoneySpoken();
  const negative = summary.saldoLibre < 0;
  const perDay = Math.floor(summary.perDay / 100) * 100;
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.xl,
        padding: 20,
        gap: spacing.lg,
        borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
        borderColor: colors.border,
        boxShadow: colors.shadowRaised,
      }}
    >
      <Pressable
        onPress={onPress ?? toggle}
        accessibilityRole={onPress ? undefined : 'button'}
        accessibilityHint={
          onPress ? undefined : hidden ? 'Muestra los montos' : 'Oculta los montos'
        }
        style={({ pressed }) => ({ gap: spacing.sm, opacity: pressed && !onPress ? 0.7 : 1 })}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 }}
        >
          <T style={{ fontWeight: '600', flex: 1 }} color={colors.textMuted}>
            Saldo libre
          </T>
          {onPress ? null : (
            <Ionicons
              name={hidden ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={colors.textMuted}
            />
          )}
        </View>
        <Money
          cents={summary.saldoLibre}
          size={fontSize.hero}
          weight="800"
          fit
          style={{ letterSpacing: -1, color: negative && !hidden ? colors.danger : colors.text }}
        />
        {hidden ? (
          <T color={colors.textMuted}>Toca para ver tus montos</T>
        ) : negative ? (
          <T color={colors.danger} style={{ fontWeight: '600' }}>
            Te faltan {money(-summary.saldoLibre)} para tus pagos
          </T>
        ) : (
          // Un solo texto que baja de renglón con letra grande (el monto nunca se corta).
          // Solo pesos enteros, hacia abajo: nunca prometer de más.
          <T
            color={colors.textMuted}
            accessibilityLabel={`Aproximadamente ${spoken(perDay)} por día hasta el ${formatWeekdayDay(periodEnd)}`}
          >
            ≈{' '}
            <T color={colors.text} style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>
              {money(perDay)}
            </T>{' '}
            por día hasta el {formatWeekdayDay(periodEnd)}
          </T>
        )}
      </Pressable>
      {children}
      {footer ? (
        <>
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
          {footer}
        </>
      ) : null}
    </View>
  );
}
