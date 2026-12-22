import AsyncStorage from '@react-native-async-storage/async-storage';
import { fromZonedTime } from 'date-fns-tz';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';

import {
  addDays,
  getNextPeriod,
  getPeriodForDate,
  minutesNowIn,
  periodNoun,
  planNotifications,
  projectDues,
  todayIn,
} from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { periodConfigOf, toFinanceTemplate, toFinanceTx, type Profile } from '../data/mappers';
import { getMilestones } from '../goals/milestones';
import { areNotificationsEnabled } from './permissions';

const WEEKLY_KEY = 'stabl.notifications.weekly';
const DAYS_AHEAD = 14;

export async function isWeeklyReviewEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(WEEKLY_KEY)) !== '0';
}

export async function setWeeklyReviewEnabled(v: boolean): Promise<void> {
  await AsyncStorage.setItem(WEEKLY_KEY, v ? '1' : '0');
}

/**
 * Reprograma las notificaciones locales de los próximos 14 días.
 * MÁXIMO 1 al día (si hay varias, se juntan en una). Sin montos en el texto.
 */
export async function rescheduleNotifications(profile: Profile): Promise<number> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!(await areNotificationsEnabled())) return 0;

  const tz = profile.timezone;
  const today = todayIn(tz);
  const to = addDays(today, DAYS_AHEAD + 3);
  const config = periodConfigOf(profile);
  const current = getPeriodForDate(config, today);

  const [templates, txs, categories] = await Promise.all([
    supabase.from('expense_templates').select('*').eq('is_active', true).then(must),
    supabase
      .from('transactions')
      .select('*')
      .eq('type', 'gasto')
      .gte('date', addDays(today, -60))
      .then(must),
    supabase.from('categories').select('id,slug').then(must),
  ]);
  const subsCat = categories.find((c) => c.slug === 'suscripciones')?.id;
  const name = (templateId: string | null, txId: string | null) => {
    const t = templateId ? templates.find((x) => x.id === templateId) : undefined;
    if (t) return t.name;
    const tx = txs.find((x) => x.id === txId);
    return tx?.note ?? 'un pago';
  };
  const isSub = (templateId: string | null) =>
    !!templateId && templates.find((t) => t.id === templateId)?.category_id === subsCat;

  const dues = projectDues({
    from: today,
    to,
    templates: templates.map(toFinanceTemplate),
    transactions: txs.map(toFinanceTx),
  }).map((d) => ({
    date: d.date,
    name: name(d.templateId, d.txId),
    isSubscription: isSub(d.templateId),
  }));

  const pendingInPeriod = txs.filter(
    (t) => t.status === 'pendiente' && t.date >= current.start && t.date <= current.end,
  ).length;

  const plan = planNotifications({
    from: today,
    nowMinutes: minutesNowIn(tz),
    days: DAYS_AHEAD,
    dues,
    periodEnd: current.end,
    pendingInPeriod,
    nextPeriodStart: getNextPeriod(config, current).start,
    goalMilestones: await getMilestones(),
    weeklyReview: await isWeeklyReviewEnabled(),
    periodNoun: periodNoun(config),
  });

  for (const n of plan) {
    const hh = String(n.hour).padStart(2, '0');
    const mm = String(n.minute).padStart(2, '0');
    const when = fromZonedTime(`${n.date}T${hh}:${mm}:00`, tz);
    if (when.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: n.title,
        body: n.body,
        data: { url: n.title === 'Revisión semanal' ? '/revision-semanal' : '/' },
      },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: when, channelId: 'default' },
    });
  }
  return plan.length;
}
