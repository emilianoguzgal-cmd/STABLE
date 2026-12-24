import AsyncStorage from '@react-native-async-storage/async-storage';
import { fromZonedTime } from 'date-fns-tz';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';

import {
  addDays,
  pendingBudgetAlerts,
  pruneSent,
  type VariableUsage,
  getNextPeriod,
  getPeriodForDate,
  minutesNowIn,
  periodNoun,
  planNotifications,
  projectDues,
  todayIn,
} from '@/lib/finance';
import {
  periodConfigOf,
  toFinanceTemplate,
  toFinanceTx,
  type Category,
  type Profile,
  type TemplateRow,
  type TransactionRow,
} from '../data/mappers';
import { getMilestones } from '../goals/milestones';
import { areNotificationsEnabled } from './permissions';

const WEEKLY_KEY = 'stabl.notifications.weekly';
const BUDGET_KEY = 'stabl.notifications.budget';
/** Alertas de presupuesto ya mandadas o programadas, y el último plan (para "1 al día") */
const BUDGET_STATE_KEY = 'stabl.budgetAlerts.v1';
const LAST_PLAN_KEY = 'stabl.notifications.lastPlan';
const DAYS_AHEAD = 14;

// Al cambiar un ajuste se pide reprogramar (lo hace useNotificationScheduler con los datos guardados)
let rescheduleVersion = 0;
const rescheduleListeners = new Set<() => void>();
export function requestReschedule() {
  rescheduleVersion++;
  for (const fn of rescheduleListeners) fn();
}
export function subscribeReschedule(fn: () => void): () => void {
  rescheduleListeners.add(fn);
  return () => rescheduleListeners.delete(fn);
}
export function getRescheduleVersion(): number {
  return rescheduleVersion;
}

export async function isBudgetAlertsEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(BUDGET_KEY)) !== '0';
}

export async function setBudgetAlertsEnabled(v: boolean): Promise<void> {
  await AsyncStorage.setItem(BUDGET_KEY, v ? '1' : '0');
}

interface BudgetState {
  sent: string[];
  /** Claves programadas y cuándo salen; al pasar esa hora cuentan como mandadas */
  scheduled: { keys: string[]; at: string }[];
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export interface ScheduleData {
  templates: readonly TemplateRow[];
  /** Movimientos recientes (los guardados en el celular, incluidos los aún sin subir) */
  transactions: readonly TransactionRow[];
  categories: readonly Pick<Category, 'id' | 'slug'>[];
  /** Presupuestos del periodo actual */
  budget?: { periodStart: string; variables: readonly VariableUsage[] };
  /** Préstamos con fecha esperada (sin montos) */
  loanReminders?: readonly { date: string; text: string }[];
}

export async function isWeeklyReviewEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(WEEKLY_KEY)) !== '0';
}

export async function setWeeklyReviewEnabled(v: boolean): Promise<void> {
  await AsyncStorage.setItem(WEEKLY_KEY, v ? '1' : '0');
}

/**
 * Reprograma las notificaciones locales de los próximos 14 días.
 * MÁXIMO 1 al día (si hay varias, se juntan en una). Sin montos en el texto.
 * Usa los datos ya guardados en el celular, así que funciona sin internet.
 */
export async function rescheduleNotifications(
  profile: Profile,
  data: ScheduleData,
): Promise<number> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!(await areNotificationsEnabled())) return 0;

  const tz = profile.timezone;
  const today = todayIn(tz);
  const to = addDays(today, DAYS_AHEAD + 3);
  const config = periodConfigOf(profile);
  const current = getPeriodForDate(config, today);
  const nowIso = new Date().toISOString();

  const templates = data.templates.filter((t) => t.is_active);
  const txs = data.transactions.filter((t) => t.type === 'gasto' && t.date >= addDays(today, -60));
  const categories = data.categories;

  // "1 al día": si hoy ya salió una notificación del plan anterior, hoy no sale otra
  const lastPlan = await readJson<{ date: string; at: string }[]>(LAST_PLAN_KEY, []);
  const todayUsed = lastPlan.some((p) => p.date === today && p.at <= nowIso);

  // Alertas de presupuesto: lo programado que ya salió cuenta como mandado
  const state = await readJson<BudgetState>(BUDGET_STATE_KEY, { sent: [], scheduled: [] });
  const periodStart = data.budget?.periodStart ?? current.start;
  const sent = pruneSent(
    [...state.sent, ...state.scheduled.filter((x) => x.at <= nowIso).flatMap((x) => x.keys)],
    periodStart,
  );
  const budgetAlerts =
    data.budget && (await isBudgetAlertsEnabled())
      ? pendingBudgetAlerts(data.budget.variables, periodStart, sent)
      : [];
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
    budgetAlerts,
    todayUsed,
    loanReminders: data.loanReminders,
  });

  const planned: { date: string; at: string }[] = [];
  const scheduled: BudgetState['scheduled'] = [];
  for (const n of plan) {
    const hh = String(n.hour).padStart(2, '0');
    const mm = String(n.minute).padStart(2, '0');
    const when = fromZonedTime(`${n.date}T${hh}:${mm}:00`, tz);
    if (when.getTime() <= Date.now()) continue;
    planned.push({ date: n.date, at: when.toISOString() });
    if (n.budgetKeys) scheduled.push({ keys: n.budgetKeys, at: when.toISOString() });
    await Notifications.scheduleNotificationAsync({
      content: {
        title: n.title,
        body: n.body,
        data: { url: n.title === 'Revisión semanal' ? '/revision-semanal' : '/' },
      },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: when, channelId: 'default' },
    });
  }
  // Se conserva lo de hoy que ya salió (para no mandar otra hoy)
  const keepToday = lastPlan.filter((p) => p.date === today && p.at <= nowIso);
  await AsyncStorage.setItem(LAST_PLAN_KEY, JSON.stringify([...keepToday, ...planned]));
  await AsyncStorage.setItem(BUDGET_STATE_KEY, JSON.stringify({ sent, scheduled }));
  return plan.length;
}
