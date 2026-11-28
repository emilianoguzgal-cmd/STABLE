import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Modal, View } from 'react-native';

import type { Celebration as CelebrationKind } from '@/lib/finance';
import { radius, spacing, useTheme } from '@/theme';

import { Button, T, type IconName } from './ui';

const COPY: Record<CelebrationKind, { icon: IconName; title: string; body: string }> = {
  primer_periodo: {
    icon: 'ribbon',
    title: '¡Tu primer periodo completo!',
    body: 'Ya llevas un periodo entero con STABL. Así se construye la tranquilidad.',
  },
  saldo_a_favor: {
    icon: 'sunny',
    title: 'Cerraste con saldo a favor',
    body: 'Te sobró dinero este periodo. Bien hecho.',
  },
  meta_50: {
    icon: 'flag',
    title: '¡Vas a la mitad!',
    body: 'Llegaste al 50% de tu meta. Sigue así, a tu ritmo.',
  },
  meta_100: {
    icon: 'trophy',
    title: '¡Meta cumplida!',
    body: 'Juntaste todo lo que te propusiste. Date un aplauso.',
  },
};

/** Celebración pequeña: un mensaje y listo. Sin rachas ni presión. */
export function Celebration({
  kinds,
  onClose,
}: {
  kinds: readonly CelebrationKind[];
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const first = kinds[0];
  useEffect(() => {
    if (first)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [first]);
  if (!first) return null;
  const c = COPY[first];
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View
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
            {c.title}
          </T>
          <T align="center" color={colors.textMuted}>
            {c.body}
          </T>
          {kinds.length > 1 ? (
            <T variant="caption" align="center">
              {kinds
                .slice(1)
                .map((k) => COPY[k].title)
                .join(' · ')}
            </T>
          ) : null}
          <Button title="¡Gracias!" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </View>
      </View>
    </Modal>
  );
}
