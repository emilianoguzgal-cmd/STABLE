import { addDays, dayOfWeek, diffDays } from './dates';
import type { ISODate } from './types';

/**
 * Plan de notificaciones locales. MÁXIMO 1 al día: si hay varias, se juntan en una.
 * Prioridad (mayor a menor):
 *  1. Pagos que vencen hoy (9:00)
 *  1.2 Préstamos con fecha esperada hoy (9:00)
 *  1.5 Alertas de presupuesto 80% / 100% (en cuanto pasan; si hoy ya hubo aviso, mañana 9:00)
 *  2. Suscripción que se cobra en 3 días (9:00)
 *  3. Faltan 3 días para cerrar el periodo y hay pendientes (9:00)
 *  4. Inicio de periodo nuevo (9:00)
 *  5. Avance de metas 25/50/75/100 (20:00)
 *  6. Revisión semanal (domingo 19:00)
 * La notificación del día sale a la hora del aviso de mayor prioridad.
 */
export interface DueLite {
  date: ISODate;
  name: string;
  isSubscription: boolean;
}

export interface NotificationPlanInput {
  from: ISODate;
  /** Minutos desde medianoche (hora local) para no programar lo que ya pasó hoy */
  nowMinutes: number;
  days: number;
  dues: readonly DueLite[];
  periodEnd: ISODate;
  pendingInPeriod: number;
  nextPeriodStart: ISODate;
  goalMilestones: readonly { date: ISODate; goalName: string; percent: number }[];
  weeklyReview: boolean;
  /** "quincena" o "mes" para los títulos */
  periodNoun?: string;
  /** Alertas de presupuesto que aún no se mandan */
  budgetAlerts?: readonly { text: string; keys: readonly string[] }[];
  /** Hoy ya salió una notificación: no se manda otra hasta mañana */
  todayUsed?: boolean;
  /** Préstamos con fecha esperada de pago */
  loanReminders?: readonly { date: ISODate; text: string }[];
}

export interface PlannedNotification {
  date: ISODate;
  hour: number;
  minute: number;
  title: string;
  body: string;
  /** Alertas de presupuesto que van en esta notificación */
  budgetKeys?: string[];
}

interface Candidate {
  priority: number;
  hour: number;
  minute?: number;
  title: string;
  text: string;
  budgetKeys?: string[];
}

export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

function candidatesFor(day: ISODate, input: NotificationPlanInput): Candidate[] {
  const c: Candidate[] = [];
  const today = input.dues.filter((d) => d.date === day).map((d) => d.name);
  if (today.length) {
    c.push({ priority: 1, hour: 9, title: 'Pagos de hoy', text: `Hoy vence ${joinNames(today)}.` });
  }
  const loans = (input.loanReminders ?? []).filter((l) => l.date === day);
  if (loans.length) {
    c.push({
      priority: 1.2,
      hour: 9,
      title: 'Préstamos',
      text: loans.map((l) => l.text).join(' '),
    });
  }
  const in3 = addDays(day, 3);
  const subs = input.dues.filter((d) => d.isSubscription && d.date === in3).map((d) => d.name);
  if (subs.length) {
    c.push({
      priority: 2,
      hour: 9,
      title: 'Suscripción próxima',
      text: `${joinNames(subs)} se ${subs.length === 1 ? 'cobra' : 'cobran'} en 3 días.`,
    });
  }
  if (input.pendingInPeriod > 0 && diffDays(day, input.periodEnd) === 3) {
    const n = input.pendingInPeriod;
    c.push({
      priority: 3,
      hour: 9,
      title: `Fin de ${input.periodNoun ?? 'periodo'}`,
      text: `Faltan 3 días y tienes ${n} ${n === 1 ? 'pago pendiente' : 'pagos pendientes'}.`,
    });
  }
  if (day === input.nextPeriodStart) {
    c.push({
      priority: 4,
      hour: 9,
      title:
        input.periodNoun === 'quincena'
          ? 'Nueva quincena'
          : `Nuevo ${input.periodNoun ?? 'periodo'}`,
      text: 'Mira cuánto puedes gastar.',
    });
  }
  const goals = input.goalMilestones.filter((g) => g.date === day);
  for (const g of goals) {
    c.push({
      priority: 5,
      hour: 20,
      title: 'Avance de meta',
      text: `Llegaste al ${g.percent}% de ${g.goalName}.`,
    });
  }
  if (input.weeklyReview && dayOfWeek(day) === 0) {
    c.push({
      priority: 6,
      hour: 19,
      title: 'Revisión semanal',
      text: 'Tu revisión semanal está lista.',
    });
  }
  return c;
}

function budgetCandidate(
  alerts: readonly { text: string; keys: readonly string[] }[],
  hour: number,
  minute: number,
): Candidate {
  return {
    priority: 1.5,
    hour,
    minute,
    title: alerts.length === 1 ? 'Presupuesto' : 'Presupuestos',
    text: alerts.map((a) => `${a.text}.`).join(' '),
    budgetKeys: alerts.flatMap((a) => [...a.keys]),
  };
}

export function planNotifications(input: NotificationPlanInput): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  const alerts = input.budgetAlerts ?? [];
  // Las alertas de presupuesto salen en cuanto pasan (en 1 minuto); si hoy ya hubo aviso
  // o ya es muy tarde, mañana a las 9:00 junto con lo demás.
  const asap = input.nowMinutes + 1;
  const budgetToday = alerts.length > 0 && !input.todayUsed && asap < 22 * 60;
  for (let i = 0; i < input.days; i++) {
    const day = addDays(input.from, i);
    if (i === 0 && input.todayUsed) continue;
    let cands = candidatesFor(day, input);
    if (i === 0) {
      cands = cands.filter((c) => c.hour * 60 > input.nowMinutes);
      if (budgetToday) cands.push(budgetCandidate(alerts, Math.floor(asap / 60), asap % 60));
    }
    if (i === 1 && alerts.length > 0 && !budgetToday) cands.push(budgetCandidate(alerts, 9, 0));
    cands.sort((a, b) => a.priority - b.priority);
    const top = cands[0];
    if (!top) continue;
    const budgetKeys = cands.flatMap((c) => c.budgetKeys ?? []);
    out.push({
      date: day,
      hour: top.hour,
      minute: top.minute ?? 0,
      title: top.title,
      body: cands.map((c) => c.text).join(' '),
      ...(budgetKeys.length > 0 ? { budgetKeys } : {}),
    });
  }
  return out;
}
