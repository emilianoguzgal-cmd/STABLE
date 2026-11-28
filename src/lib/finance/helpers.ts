import { sumCents, type Cents } from '../money';

/** Suma de montos de una lista (transacciones o plantillas). */
export function totalOf(items: readonly { amount: Cents }[]): Cents {
  return sumCents(items.map((i) => i.amount));
}

/**
 * Monto del ajuste de saldo.
 * - "real": el usuario dice cuánto tiene; el ajuste es la diferencia con lo calculado.
 * - "diferencia": el usuario dice cuánto sumar o restar.
 */
export function adjustmentAmount(
  args:
    | { mode: 'real'; real: Cents | null; tengo: Cents }
    | { mode: 'diferencia'; diff: Cents | null; sign: 'mas' | 'menos' },
): Cents | null {
  if (args.mode === 'real') return args.real === null ? null : args.real - args.tengo;
  if (args.diff === null) return null;
  return args.sign === 'mas' ? args.diff : -args.diff;
}
