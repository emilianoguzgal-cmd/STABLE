import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, T, type IconName } from '@/components/ui';
import { fontSize, spacing, useTheme } from '@/theme';

import { useOfflineStatus } from './OfflineProvider';
import { dismissRejected } from './runtime';

/**
 * Aviso discreto arriba: "Sin conexión" / "Sincronizando…". No bloquea nada.
 * Va antes de la navegación (en el mismo flujo), así que nunca tapa encabezados ni títulos.
 * Si la base no aceptó algún cambio, lo dice una vez (se quita con un toque).
 */
export function OfflineBanner() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { online, syncing, pending, rejected } = useOfflineStatus();

  let icon: IconName;
  let text: string;
  let onPress: (() => void) | undefined;
  if (!online) {
    icon = 'cloud-offline-outline';
    text = pending > 0 ? `Sin conexión · ${pending} por subir` : 'Sin conexión';
  } else if (syncing && pending > 0) {
    icon = 'sync-outline';
    text = 'Sincronizando…';
  } else if (rejected > 0) {
    icon = 'alert-circle-outline';
    text = rejected === 1 ? '1 cambio no se guardó' : `${rejected} cambios no se guardaron`;
    onPress = dismissRejected;
  } else {
    return null;
  }

  // Franja delgada arriba que empuja el contenido (no tapa nada). Ocupa la zona de la hora;
  // las pantallas de abajo ya no suman ese espacio porque su área segura se mide donde quedan.
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLiveRegion="polite"
      accessibilityLabel={onPress ? `${text}. Toca para cerrar` : text}
      style={{
        paddingTop: insets.top,
        backgroundColor: colors.cardAlt,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.xs,
          minHeight: 28,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.xs,
        }}
      >
        <Icon name={icon} size={16} color={rejected > 0 && online ? colors.warning : colors.text} />
        <T style={{ fontSize: fontSize.xs, fontWeight: '600' }}>{text}</T>
      </View>
    </Pressable>
  );
}
