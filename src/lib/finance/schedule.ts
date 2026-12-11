import { billHistoryOf, dueAmount, isScheduledKind } from './bills';
import { addDays, clampedDate, diffDays, monthIndex, parseISODate } from './dates';
import type { Frequency, ISODate, Schedule, TemplateKind } from './types';

/** Meses entre vencimientos para frecuencias mensuales. null = no es mensual. */
export function monthStep(schedule: Pick<Schedule, 'frequency' | 'everyNMonths'>): number | null {
  switch (schedule.frequency) {
    case 'mensual':
      return 1;
    case 'bimestral':
      return 2;
    case 'trimestral':
      return 3;
    case 'semestral':
      return 6;
    case 'anual':
      return 12;
    case 'cada_n_meses':
      return Math.max(1, schedule.everyNMonths ?? 1);
    default:
      return null;
  }
}

function secondDay(schedule: Schedule): number {
  if (schedule.dueDay2) return schedule.dueDay2;
  return schedule.dueDay <= 15 ? schedule.dueDay + 15 : schedule.dueDay - 15;
}

/** Todos los vencimientos dentro de [start, end] (incluidos), nunca antes del ancla. */
export function dueDatesInRange(schedule: Schedule, start: ISODate, end: ISODate): ISODate[] {
  const from = start > schedule.anchorDate ? start : schedule.anchorDate;
  if (from > end) return [];
  const out: ISODate[] = [];

  if (schedule.frequency === 'semanal') {
    const offset = diffDays(schedule.anchorDate, from);
    const k = Math.ceil(offset / 7);
    for (let d = addDays(schedule.anchorDate, k * 7); d <= end; d = addDays(d, 7)) out.push(d);
    return out;
  }

  const first = parseISODate(from);
  const last = parseISODate(end);
  const step = monthStep(schedule);
  const anchorIdx = monthIndex(schedule.anchorDate);

  for (let y = first.year, m = first.month; y * 12 + m <= last.year * 12 + last.month;) {
    const idx = y * 12 + (m - 1);
    let dates: ISODate[] = [];
    if (schedule.frequency === 'quincenal') {
      dates = [clampedDate(y, m, schedule.dueDay), clampedDate(y, m, secondDay(schedule))];
    } else if (step !== null && (idx - anchorIdx) % step === 0 && idx >= anchorIdx) {
      dates = [clampedDate(y, m, schedule.dueDay)];
    }
    for (const d of [...new Set(dates)].sort()) {
      if (d >= from && d <= end) out.push(d);
    }
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** Próximo vencimiento en o después de `from`. */
export function nextDueDate(schedule: Schedule, from: ISODate): ISODate | null {
  const step = monthStep(schedule) ?? 1;
  // Ventana suficiente para encontrar al menos un vencimiento
  const horizon = addDays(from, Math.max(31, step * 31 + 31));
  return dueDatesInRange(schedule, from, horizon)[0] ?? null;
}

/**
 * Ancla para una plantilla nueva: primera fecha con ese día (ajustado al último del mes)
 * en o después de `from`. Para semanal, el ancla es `from`.
 */
export function firstAnchor(frequency: Frequency, dueDay: number, from: ISODate): ISODate {
  if (frequency === 'semanal') return from;
  const { year, month } = parseISODate(from);
  const thisMonth = clampedDate(year, month, dueDay);
  return thisMonth >= from ? thisMonth : clampedDate(year, month + 1, dueDay);
}

/** Veces al año (aprox. para cada N meses). */
export function occurrencesPerYear(schedule: Pick<Schedule, 'frequency' | 'everyNMonths'>): number {
  if (schedule.frequency === 'semanal') return 52;
  if (schedule.frequency === 'quincenal') return 24;
  const step = monthStep(schedule) ?? 1;
  return 12 / step;
}

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  semanal: 'Semanal',
  quincenal: 'Quincenal',
  mensual: 'Mensual',
  bimestral: 'Bimestral',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
  cada_n_meses: 'Cada N meses',
};

/**
 * Opciones de "próximo cobro" para frecuencias de varios meses (bimestral, anual…):
 * las siguientes `step` fechas posibles con ese día, desde hoy.
 */
export function nextDueOptions(dueDay: number, step: number, today: ISODate): ISODate[] {
  const { year, month } = parseISODate(today);
  const out: ISODate[] = [];
  for (let k = 0; out.length < Math.max(1, step); k++) {
    const d = clampedDate(year, month + k, dueDay);
    if (d >= today) out.push(d);
  }
  return out;
}

export interface ProjectedDue {
  date: ISODate;
  templateId: string | null;
  txId: string | null;
  amount: number;
}

/**
 * Próximos vencimientos entre `from` y `to`: los pendientes que ya existen (incluidos
 * los vencidos, con la fecha `from`) más los que generarán las plantillas fijas activas
 * en fechas que todavía no tienen transacción.
 */
export function projectDues(args: {
  from: ISODate;
  to: ISODate;
  templates: readonly {
    id: string;
    kind: TemplateKind;
    amount: number;
    isActive?: boolean;
    schedule?: Schedule | null;
  }[];
  transactions: readonly {
    id: string;
    type: string;
    status: string;
    date: ISODate;
    amount: number;
    templateId?: string | null;
  }[];
}): ProjectedDue[] {
  const out: ProjectedDue[] = [];
  const existing = new Set(
    args.transactions.filter((t) => t.templateId).map((t) => `${t.templateId}|${t.date}`),
  );
  for (const t of args.transactions) {
    if (t.type !== 'gasto' || t.status !== 'pendiente' || t.date > args.to) continue;
    out.push({
      date: t.date < args.from ? args.from : t.date,
      templateId: t.templateId ?? null,
      txId: t.id,
      amount: t.amount,
    });
  }
  for (const tpl of args.templates) {
    if (!isScheduledKind(tpl.kind) || tpl.isActive === false || !tpl.schedule) continue;
    const history = tpl.kind === 'recibo' ? billHistoryOf(tpl.id, args.transactions) : undefined;
    for (const d of dueDatesInRange(tpl.schedule, args.from, args.to)) {
      if (existing.has(`${tpl.id}|${d}`)) continue;
      out.push({ date: d, templateId: tpl.id, txId: null, amount: dueAmount(tpl, d, history) });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
