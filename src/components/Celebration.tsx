import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { useReducedMotion } from '@/lib/useReducedMotion';
import { useEffect } from 'react';
import { Modal, View } from 'react-native';

import { useMoneyText } from '@/features/privacy';
import type { Celebration as CelebrationKind } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { radius, spacing, useTheme } from '@/theme';

import { Button, T, type IconName } from './ui';

const COPY: Record<CelebrationKind, { icon: IconName; title: string; body?: string }> = {
  primer_periodo: {
    icon: 'ribbon',
    title: '¡Primer periodo completo!',
  },
  saldo_a_favor: {
    icon: 'sunny',
    title: 'Te sobraron {monto}',
  },
  meta_50: {
    icon: 'flag',
    title: '¡Vas a la mitad!',
  },
  meta_100: {
    icon: 'trophy',
    title: '¡Meta cumplida!',
  },
};

/** Celebración pequeña: un mensaje y listo. Sin rachas ni presión. */
export function Celebration({
  kinds,
  amount,
  onClose,
}: {
  kinds: readonly CelebrationKind[];
  /** Lo que sobró, para "Te sobraron $X" */
  amount?: Cents;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const money = useMoneyText();
  const reduced = useReducedMotion();
  const titleOf = (k: CelebrationKind) =>
    COPY[k].title.replace('{monto}', amount ? money(amount) : 'dinero');
  const first = kinds[0];
  useEffect(() => {
    if (first)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [first]);
  if (!first) return null;
  const c = COPY[first];
  return (
    <Modal transparent animationType={reduced ? 'none' : 'fade'} visible onRequestClose={onClose}>
      <View
        accessibilityViewIsModal
        style={{
          flex: 1,
          backgroundColor: colors.overlay,
          alignItems: 'center',
          justifyContent: 'center',
          padding: spacing.xl,
        }}
      >
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: radius.xl,
            padding: spacing.xl,
            alignItems: 'center',
            gap: spacing.md,
            width: '100%',
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: colors.positiveSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={c.icon} size={36} color={colors.positive} />
          </View>
          <T variant="title" align="center">
            {titleOf(first)}
          </T>
          <T align="center" color={colors.textMuted}>
            {c.body}
          </T>
          {kinds.length > 1 ? (
            <T variant="caption" align="center">
              {kinds
                .slice(1)
                .map((k) => titleOf(k))
                .join(' · ')}
            </T>
          ) : null}
          <Button title="¡Gracias!" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </View>
      </View>
    </Modal>
  );
}
