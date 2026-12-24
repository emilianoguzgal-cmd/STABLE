/**
 * Alertas de presupuesto: al 80% ("Súper: llevas 80%") y al 100% ("Súper: ya usaste todo").
 * Cada alerta se manda una sola vez por presupuesto y periodo. Sin React.
 */
import type { Cents } from '../money';
import type { ISODate, VariableUsage } from './types';

export type BudgetLevel = 0 | 80 | 100;

/** Porcentaje usado (entero hacia abajo; 0 si no hay presupuesto). */
export function percentUsed(spent: Cents, budget: Cents): number {
  if (budget <= 0) return spent > 0 ? 100 : 0;
  return Math.floor((spent * 100) / budget);
}

export function budgetLevel(percent: number): BudgetLevel {
  if (percent >= 100) return 100;
  if (percent >= 80) return 80;
  return 0;
}

export function budgetAlertText(name: string, level: Exclude<BudgetLevel, 0>): string {
  return level === 100 ? `${name}: ya usaste todo` : `${name}: llevas 80%`;
}

/** Color de la barra: normal, ámbar al 80%, rojo suave al 100%. */
export function budgetTone(percent: number): 'normal' | 'warning' | 'danger' {
  const l = budgetLevel(percent);
  return l === 100 ? 'danger' : l === 80 ? 'warning' : 'normal';
}

export function alertKey(periodStart: ISODate, templateId: string, level: 80 | 100): string {
  return `${periodStart}:${templateId}:${level}`;
}

export interface BudgetAlert {
  templateId: string;
  level: 80 | 100;
  text: string;
  /** Claves que quedan cubiertas (al pasar de golpe al 100% también se da por mandado el 80%) */
  keys: string[];
}

/** Alertas que tocan y no se han mandado en este periodo. */
export function pendingBudgetAlerts(
  variables: readonly Pick<VariableUsage, 'templateId' | 'name' | 'budget' | 'spent'>[],
  periodStart: ISODate,
  sent: readonly string[],
): BudgetAlert[] {
  const done = new Set(sent);
  const out: BudgetAlert[] = [];
  for (const v of variables) {
    if (v.budget <= 0) continue;
    const level = budgetLevel(percentUsed(v.spent, v.budget));
    if (level === 0) continue;
    const k80 = alertKey(periodStart, v.templateId, 80);
    const k100 = alertKey(periodStart, v.templateId, 100);
    if (level === 100 && !done.has(k100)) {
      out.push({
        templateId: v.templateId,
        level: 100,
        text: budgetAlertText(v.name, 100),
        keys: [k80, k100],
      });
    } else if (level === 80 && !done.has(k80)) {
      out.push({
        templateId: v.templateId,
        level: 80,
        text: budgetAlertText(v.name, 80),
        keys: [k80],
      });
    }
  }
  // Primero los que ya se acabaron
  return out.sort((a, b) => b.level - a.level);
}

/**
 * ¿Este gasto hace que el presupuesto cruce el 80% o el 100%? Para avisar en la app
 * justo después de guardar. null si no cruza nada.
 */
export function crossedBy(
  usage: Pick<VariableUsage, 'name' | 'budget' | 'spent'>,
  amount: Cents,
): { level: 80 | 100; text: string } | null {
  if (usage.budget <= 0 || amount <= 0) return null;
  const before = budgetLevel(percentUsed(usage.spent, usage.budget));
  const after = budgetLevel(percentUsed(usage.spent + amount, usage.budget));
  if (after > before && after !== 0)
    return { level: after, text: budgetAlertText(usage.name, after) };
  return null;
}

/** Quita las claves de periodos anteriores (para que no crezca sin fin). */
export function pruneSent(sent: readonly string[], periodStart: ISODate): string[] {
  return sent.filter((k) => k.startsWith(`${periodStart}:`));
}
