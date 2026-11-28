import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useProfile } from '../data/queries';
import { useCurrentSummary } from '../data/useSummary';
import { rescheduleNotifications } from './scheduler';

const isNative = Platform.OS !== 'web';

if (isNative) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Abre la pantalla indicada al tocar una notificación. (En web no hay notificaciones.) */
export const useNotificationRouting = isNative ? useNotificationRoutingNative : () => undefined;

function useNotificationRoutingNative() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const url = response.notification.request.content.data?.url;
    if (url === '/revision-semanal') {
      router.push({ pathname: '/revision-semanal', params: { source: 'notificacion' } });
    } else {
      router.push('/');
    }
  }, [response, router]);
}

/** Reprograma cuando cambian los pagos del periodo (pagar, agregar, editar). */
export function useNotificationScheduler() {
  const profile = useProfile();
  const cs = useCurrentSummary();
  const key = cs.transactions.map((t) => `${t.id}:${t.status}:${t.date}`).join('|');
  useEffect(() => {
    if (!profile.data || !isNative) return;
    const timer = setTimeout(() => {
      if (profile.data) rescheduleNotifications(profile.data).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(timer);
  }, [profile.data, key]);
}
