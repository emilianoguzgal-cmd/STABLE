import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  isBudgetAlertsEnabled,
  isWeeklyReviewEnabled,
  requestReschedule,
  setBudgetAlertsEnabled,
  setWeeklyReviewEnabled,
} from '@/features/notifications/scheduler';
import { spacing, useTheme } from '@/theme';

const LIST = [
  'Pagos de hoy (9:00 am)',
  'Presupuestos al 80% y al 100%',
  'Suscripciones (3 días antes)',
  'Fin de quincena o mes',
  'Inicio de quincena o mes',
  'Avance de metas',
  'Revisión semanal (domingo 7:00 pm)',
];

export default function NotificacionesScreen() {
  const { colors } = useTheme();
  const profile = useProfile();
  const qc = useQueryClient();
  const state = useQuery({
    queryKey: ['notificationSettings'],
    queryFn: async () => ({
      enabled: await areNotificationsEnabled(),
      weekly: await isWeeklyReviewEnabled(),
      budget: await isBudgetAlertsEnabled(),
    }),
  });

  if (!state.data || !profile.data) return <LoadState />;
  const { enabled, weekly, budget } = state.data;

  const apply = async () => {
    await qc.invalidateQueries({ queryKey: ['notificationSettings'] });
    requestReschedule();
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
          body="Actívalos en los ajustes del teléfono."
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
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>Alertas de presupuesto</T>
            <T variant="caption">Al 80% y al 100%. Una vez por presupuesto cada periodo.</T>
          </View>
          <Switch
            value={budget}
            onValueChange={async (v) => {
              await setBudgetAlertsEnabled(v);
              await apply();
            }}
            trackColor={{ true: colors.link, false: colors.inputBorder }}
            accessibilityLabel="Alertas de presupuesto"
          />
        </Row>
      </Card>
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
