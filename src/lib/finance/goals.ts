import { divCeil, sumCents, type Cents } from '../money';
import { countPeriodsUntil } from './period';
import type { GoalMovement, ISODate, PeriodConfig } from './types';

export function goalBalance(movements: readonly GoalMovement[], goalId: string): Cents {
  return sumCents(movements.filter((m) => m.goalId === goalId).map((m) => m.amount));
}

/** Progreso 0–100 (entero, con tope en 100). */
export function goalProgress(balance: Cents, target: Cents): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.floor((Math.max(0, balance) * 100) / target));
}

export function canWithdraw(balance: Cents, amount: Cents): boolean {
  return amount > 0 && amount <= balance;
}

/**
 * Cuánto apartar por periodo para llegar a la meta en la fecha objetivo
 * (redondeo hacia arriba). Si la fecha ya pasó, todo lo que falta.
 */
export function perPeriodContribution(
  config: PeriodConfig,
  balance: Cents,
  target: Cents,
  targetDate: ISODate,
  today: ISODate,
): Cents {
  const remaining = Math.max(0, target - balance);
  if (remaining === 0) return 0;
  const periods = countPeriodsUntil(config, today, targetDate);
  if (periods <= 0) return remaining;
  return divCeil(remaining, periods);
}

export interface GoalBalanceLite {
  goalId: string;
  name: string;
  balance: Cents;
}

/** Si el Saldo libre es negativo y hay metas con dinero, sugiere un retiro. */
export function suggestWithdrawal(
  saldoLibre: Cents,
  goals: readonly GoalBalanceLite[],
): { goalId: string; name: string; amount: Cents } | null {
  if (saldoLibre >= 0) return null;
  const best = [...goals].filter((g) => g.balance > 0).sort((a, b) => b.balance - a.balance)[0];
  if (!best) return null;
  return { goalId: best.goalId, name: best.name, amount: Math.min(-saldoLibre, best.balance) };
}

export const GOAL_MILESTONES = [25, 50, 75, 100] as const;

/** Hitos (25/50/75/100) que se cruzaron al pasar de `before` a `after`. */
export function milestonesCrossed(before: Cents, after: Cents, target: Cents): number[] {
  if (after <= before || target <= 0) return [];
  const pb = goalProgress(before, target);
  const pa = goalProgress(after, target);
  return GOAL_MILESTONES.filter((m) => pb < m && pa >= m);
}

/** Vista previa de apartar/retirar: nuevo acumulado, si es válido y si deja el Saldo libre en negativo. */
export function previewGoalMovement(args: {
  mode: 'apartar' | 'retirar';
  amount: Cents;
  balance: Cents;
  saldoLibre: Cents;
}): { signed: Cents; newBalance: Cents; valid: boolean; leavesNegative: boolean } {
  const signed = args.mode === 'apartar' ? args.amount : -args.amount;
  const valid =
    args.amount > 0 && (args.mode === 'apartar' || canWithdraw(args.balance, args.amount));
  return {
    signed,
    newBalance: args.balance + signed,
    valid,
    leavesNegative: args.mode === 'apartar' && args.saldoLibre - args.amount < 0,
  };
}
