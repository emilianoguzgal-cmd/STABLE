import { useQuery } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { useCategories, useProfile, useRecentTransactions, useTemplates } from '../data/queries';
import { useCurrentSummary } from '../data/useSummary';
import { useLoans } from '@/features/loans/hooks';
import { loanReminders } from '@/lib/finance';

import {
  getRescheduleVersion,
  isBudgetAlertsEnabled,
  rescheduleNotifications,
  subscribeReschedule,
} from './scheduler';

/** ¿Están prendidas las alertas de presupuesto? (Ajustes → Notificaciones) */
export function useBudgetAlertsEnabled(): boolean {
  const q = useQuery({
    queryKey: ['notificationSettings', 'budget'],
    queryFn: isBudgetAlertsEnabled,
  });
  return q.data ?? true;
}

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

/**
 * Reprograma cuando cambian los pagos o los presupuestos del periodo (pagar, agregar, editar).
 * Con los datos guardados en el celular: funciona sin internet.
 */
export function useNotificationScheduler() {
  const profile = useProfile();
  const cs = useCurrentSummary();
  const templates = useTemplates();
  const recent = useRecentTransactions();
  const categories = useCategories();
  const variables = cs.summary?.variables;
  const loans = useLoans();
  const version = useSyncExternalStore(
    subscribeReschedule,
    getRescheduleVersion,
    getRescheduleVersion,
  );
  const key = [
    version,
    cs.transactions.map((t) => `${t.id}:${t.status}:${t.date}:${t.amount}`).join('|'),
    (variables ?? []).map((v) => `${v.templateId}:${v.spent}:${v.budget}`).join('|'),
    recent.dataUpdatedAt,
    loans.loans.map((l) => `${l.id}:${l.dueDate}:${l.amount}`).join('|'),
    loans.payments.length,
  ].join('#');
  const ref = useRef({ cs, templates, recent, categories, loans });
  useEffect(() => {
    ref.current = { cs, templates, recent, categories, loans };
  });
  useEffect(() => {
    if (!profile.data || !isNative) return;
    const timer = setTimeout(() => {
      const { cs: c, templates: t, recent: r, categories: cat, loans: l } = ref.current;
      if (!profile.data || !t.data || !r.data || !cat.data) return;
      rescheduleNotifications(profile.data, {
        templates: t.data,
        transactions: r.data,
        categories: cat.data,
        budget:
          c.period && c.summary
            ? { periodStart: c.period.start_date, variables: c.summary.variables }
            : undefined,
        loanReminders: loanReminders(l.loans, l.payments),
      }).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(timer);
  }, [profile.data, key]);
}
