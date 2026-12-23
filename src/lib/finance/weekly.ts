import { sumCents, type Cents } from '../money';
import { addDays, dayOfWeek, diffDays } from './dates';
import { goalProgress } from './goals';
import { isCategorySpend } from './summary';
import type { FinanceTransaction, ISODate, PeriodRange } from './types';

/** Semana de lunes a domingo que contiene `today`. */
export function weekRange(today: ISODate): PeriodRange {
  const dow = dayOfWeek(today); // 0 domingo
  const back = dow === 0 ? 6 : dow - 1;
  const start = addDays(today, -back);
  return { start, end: addDays(start, 6) };
}

export interface UpcomingLite {
  date: ISODate;
  name: string;
  amount: Cents;
}

export interface WeeklyReview {
  range: PeriodRange;
  spent: Cents;
  paymentsMade: number;
  nextWeek: UpcomingLite[];
  nextWeekTotal: Cents;
  goals: { name: string; percent: number }[];
}

export function weeklyReview(input: {
  today: ISODate;
  transactions: readonly FinanceTransaction[];
  upcoming: readonly UpcomingLite[];
  goals: readonly { name: string; balance: Cents; target: Cents }[];
}): WeeklyReview {
  const range = weekRange(input.today);
  const inWeek = input.transactions.filter(
    (t) =>
      isCategorySpend(t) && t.status === 'pagado' && t.date >= range.start && t.date <= range.end,
  );
  const nextStart = addDays(range.end, 1);
  const nextEnd = addDays(range.end, 7);
  const nextWeek = input.upcoming
    .filter((u) => u.date >= nextStart && u.date <= nextEnd)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    range,
    spent: sumCents(inWeek.map((t) => t.amount)),
    paymentsMade: inWeek.filter((t) => !!t.templateId).length,
    nextWeek,
    nextWeekTotal: sumCents(nextWeek.map((u) => u.amount)),
    goals: input.goals.map((g) => ({ name: g.name, percent: goalProgress(g.balance, g.target) })),
  };
}

/** Mensaje amable si no registra nada en 5 días (nunca culpa). */
export function needsNudge(lastActivity: ISODate | null, today: ISODate, days = 5): boolean {
  if (!lastActivity) return false;
  return diffDays(lastActivity, today) >= days;
}

export type Celebration = 'primer_periodo' | 'saldo_a_favor' | 'meta_50' | 'meta_100';

export function celebrationsForClose(args: {
  carryover: Cents;
  closedBefore: number;
}): Celebration[] {
  const out: Celebration[] = [];
  if (args.closedBefore === 0) out.push('primer_periodo');
  if (args.carryover > 0) out.push('saldo_a_favor');
  return out;
}

export function celebrationsForGoal(milestones: readonly number[]): Celebration[] {
  const out: Celebration[] = [];
  if (milestones.includes(50)) out.push('meta_50');
  if (milestones.includes(100)) out.push('meta_100');
  return out;
}
