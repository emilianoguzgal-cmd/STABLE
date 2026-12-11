import { useQuery } from '@tanstack/react-query';
import { Linking, Switch, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Banner, Button, Card, Divider, Row, Screen, T } from '@/components/ui';
import { useProfile } from '@/features/data/queries';
import {
  areNotificationsEnabled,
  requestNotificationPermission,
  setNotificationsEnabled,
} from '@/features/notifications/permissions';
import {
  isWeeklyReviewEnabled,
  rescheduleNotifications,
  setWeeklyReviewEnabled,
} from '@/features/notifications/scheduler';
import { spacing, useTheme } from '@/theme';

const LIST = [
  'Pagos que vencen hoy (9:00 am)',
  'Suscripción que se cobra en 3 días',
  'Faltan 3 días para cerrar el periodo y tienes pagos pendientes',
  'Empieza tu periodo nuevo',
  'Avance de metas (25%, 50%, 75% y 100%)',
  'Revisión semanal (domingo 7:00 pm)',
];

export default function NotificacionesScreen() {
  const { colors } = useTheme();
  const profile = useProfile();
  const state = useQuery({
    queryKey: ['notificationSettings'],
    queryFn: async () => ({
      enabled: await areNotificationsEnabled(),
      weekly: await isWeeklyReviewEnabled(),
    }),
  });

  if (!state.data || !profile.data) return <LoadState />;
  const { enabled, weekly } = state.data;

  const apply = async () => {
    await state.refetch();
    if (profile.data) await rescheduleNotifications(profile.data).catch(() => undefined);
  };

  const toggleAll = async (v: boolean) => {
    if (v) {
      const granted = await requestNotificationPermission();
      await setNotificationsEnabled(granted);
    } else {
      await setNotificationsEnabled(false);
    }
    await apply();
  };

  return (
    <Screen edges={[]}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>Recordatorios</T>
            <T variant="caption">Máximo uno al día. Si hay varios, van juntos en uno.</T>
          </View>
          <Switch
            value={enabled}
            onValueChange={toggleAll}
            trackColor={{ true: colors.link, false: colors.inputBorder }}
            accessibilityLabel="Recordatorios"
          />
        </Row>
      </Card>
      {!enabled ? (
        <Banner
          tone="neutral"
          icon="notifications-off"
          title="Los recordatorios están apagados"
          body="Si los negaste antes, puedes activarlos desde los ajustes del teléfono."
          action={
            <Button
              title="Abrir ajustes del teléfono"
              small
              variant="secondary"
              onPress={() => Linking.openSettings()}
            />
          }
        />
      ) : (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ flex: 1 }}>Revisión semanal del domingo</T>
            <Switch
              value={weekly}
              onValueChange={async (v) => {
                await setWeeklyReviewEnabled(v);
                await apply();
              }}
              trackColor={{ true: colors.link, false: colors.inputBorder }}
              accessibilityLabel="Revisión semanal"
            />
          </Row>
        </Card>
      )}
      <Card style={{ gap: spacing.sm }}>
        <T variant="label">Qué te avisamos (en este orden de importancia)</T>
        {LIST.map((l, i) => (
          <View key={l}>
            {i > 0 ? <Divider /> : null}
            <T style={{ paddingVertical: spacing.xs }}>
              {i + 1}. {l}
            </T>
          </View>
        ))}
        <T variant="caption">Nunca ponemos montos en las notificaciones.</T>
      </Card>
    </Screen>
  );
}
