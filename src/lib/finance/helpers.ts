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

export interface Shortcut {
  categoryId: string;
  templateId: string | null;
  amount: Cents;
  count: number;
}

/**
 * Atajos: los gastos capturados a mano que más se repiten (misma categoría y monto).
 * Solo cuenta gastos pagados que no generó la app.
 */
export function topShortcuts(
  txs: readonly {
    type: string;
    status: string;
    amount: Cents;
    categoryId?: string | null;
    templateId?: string | null;
    generated?: boolean;
  }[],
  n = 4,
): Shortcut[] {
  const map = new Map<string, Shortcut>();
  for (const t of txs) {
    if (t.type !== 'gasto' || t.status !== 'pagado' || t.generated || !t.categoryId) continue;
    const key = `${t.categoryId}|${t.amount}`;
    const prev = map.get(key);
    if (prev) prev.count++;
    else
      map.set(key, {
        categoryId: t.categoryId,
        templateId: t.templateId ?? null,
        amount: t.amount,
        count: 1,
      });
  }
  return [...map.values()]
    .filter((s) => s.count >= 2)
    .sort((a, b) => b.count - a.count || b.amount - a.amount)
    .slice(0, n);
}
