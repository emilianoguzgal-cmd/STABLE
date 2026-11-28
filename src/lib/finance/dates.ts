import { formatInTimeZone } from 'date-fns-tz';

import type { ISODate } from './types';

/**
 * Utilidades de fecha sin hora. Se calcula en UTC puro para que la zona del
 * teléfono nunca mueva un día. "Hoy" se obtiene en America/Monterrey.
 */
export const APP_TIMEZONE = 'America/Monterrey';

const MS_PER_DAY = 86_400_000;

export interface DateParts {
  year: number;
  month: number; // 1–12
  day: number;
}

export function toISODate(year: number, month: number, day: number): ISODate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseISODate(iso: ISODate): DateParts {
  const [y, m, d] = iso.split('-');
  return { year: Number(y), month: Number(m), day: Number(d) };
}

function toUTCms(iso: ISODate): number {
  const { year, month, day } = parseISODate(iso);
  return Date.UTC(year, month - 1, day);
}

function fromUTCms(ms: number): ISODate {
  const d = new Date(ms);
  return toISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDays(iso: ISODate, days: number): ISODate {
  return fromUTCms(toUTCms(iso) + days * MS_PER_DAY);
}

/** b − a en días */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTCms(b) - toUTCms(a)) / MS_PER_DAY);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Normaliza año/mes (mes puede salir de 1–12) */
export function normalizeMonth(year: number, month: number): { year: number; month: number } {
  const idx = year * 12 + (month - 1);
  return { year: Math.floor(idx / 12), month: (((idx % 12) + 12) % 12) + 1 };
}

/** Fecha con el día pedido; si no existe en el mes, el último día del mes. */
export function clampedDate(year: number, month: number, day: number): ISODate {
  const n = normalizeMonth(year, month);
  return toISODate(n.year, n.month, Math.min(day, daysInMonth(n.year, n.month)));
}

/** Índice absoluto de mes (para ciclos de N meses) */
export function monthIndex(iso: ISODate): number {
  const { year, month } = parseISODate(iso);
  return year * 12 + (month - 1);
}

/** 0 = domingo … 6 = sábado */
export function dayOfWeek(iso: ISODate): number {
  return new Date(toUTCms(iso)).getUTCDay();
}

export function minDate(a: ISODate, b: ISODate): ISODate {
  return a <= b ? a : b;
}

export function maxDate(a: ISODate, b: ISODate): ISODate {
  return a >= b ? a : b;
}

export function isWithin(date: ISODate, start: ISODate, end: ISODate): boolean {
  return date >= start && date <= end;
}

/** Fecha de hoy en la zona indicada (por defecto America/Monterrey). */
export function todayIn(timeZone: string = APP_TIMEZONE, now: Date = new Date()): ISODate {
  return formatInTimeZone(now, timeZone, 'yyyy-MM-dd');
}

/** Minutos desde la medianoche en la zona indicada. */
export function minutesNowIn(timeZone: string = APP_TIMEZONE, now: Date = new Date()): number {
  const hm = formatInTimeZone(now, timeZone, 'HH:mm');
  const [h, m] = hm.split(':');
  return Number(h) * 60 + Number(m);
}

const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "28 nov" */
export function formatShortDate(iso: ISODate): string {
  const { month, day } = parseISODate(iso);
  return `${day} ${MONTHS_SHORT[month - 1] ?? ''}`;
}

/** "sábado 28" */
export function formatWeekdayDay(iso: ISODate): string {
  return `${WEEKDAYS[dayOfWeek(iso)] ?? ''} ${parseISODate(iso).day}`;
}

/** "16 nov – 30 nov" */
export function formatRange(start: ISODate, end: ISODate): string {
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}
