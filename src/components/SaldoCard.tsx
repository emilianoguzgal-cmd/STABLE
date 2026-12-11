import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatWeekdayDay, type PeriodSummary } from '@/lib/finance';
import { usePrivacy } from '@/features/privacy';
import { fontSize, radius, spacing, useTheme } from '@/theme';

import { Money } from './Money';
import { Chip, T } from './ui';

/** Tarjeta principal: Saldo libre y "≈ $X por día hasta el DÍA". Tocarla oculta los montos. */
export function SaldoCard({
  summary,
  periodEnd,
  onPress,
  children,
}: {
  summary: PeriodSummary;
  periodEnd: string;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const { colors, isDark } = useTheme();
  const { hidden, toggle } = usePrivacy();
  const negative = summary.saldoLibre < 0;
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.xl,
        padding: spacing.xl,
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
        style={({ pressed }) => ({ gap: spacing.xs, opacity: pressed && !onPress ? 0.7 : 1 })}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 }}
        >
          <T style={{ fontWeight: '600', flex: 1 }} color={colors.textMuted}>
            Saldo libre
          </T>
          {negative && !hidden ? (
            <Chip label="Sobregiro" tone="danger" icon="alert-circle" />
          ) : null}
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
          <T color={colors.textMuted}>
            Te faltan para cubrir lo comprometido. Revisa qué puede esperar.
          </T>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            <T color={colors.textMuted}>≈</T>
            <Money cents={summary.perDay} size={fontSize.md} weight="700" />
            <T color={colors.textMuted}>por día hasta el {formatWeekdayDay(periodEnd)}</T>
          </View>
        )}
      </Pressable>
      {children}
    </View>
  );
}
