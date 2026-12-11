import type { Cents } from '@/lib/money';

/** Lo que falta para la meta, solo para mostrarlo (nunca negativo). */
export function goalMissing(balance: Cents, target: Cents): Cents {
  return Math.max(0, target - balance);
}
