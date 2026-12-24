/**
 * Finanzas compartidas (montos en centavos). Sin React.
 *
 * Saldo de cada persona en el grupo: lo que pagó − su parte ± liquidaciones.
 *  - Positivo: le deben. Negativo: debe.
 * En tus finanzas:
 *  - Lo que pagas por el grupo sale de "En tu cuenta" (como prestar).
 *  - Tu parte de cada gasto cuenta en tus presupuestos (aunque otro haya pagado).
 *  - Lo que debes al grupo va en "Por pagar"; lo que te deben, en "Te deben".
 *  - Liquidar mueve dinero: pagar sale de tu cuenta, cobrar entra.
 */
import { sumCents, type Cents } from '../money';
import type { ISODate, PeriodRange } from './types';

export type SplitType = 'igual' | 'monto' | 'porcentaje';

export interface Share {
  userId: string;
  amount: Cents;
}

export interface SharedExpense {
  id: string;
  groupId: string;
  paidBy: string;
  amount: Cents;
  description: string;
  /** Slug de categoría común (cada quien lo cruza con sus categorías) */
  categorySlug: string | null;
  date: ISODate;
  splitType: SplitType;
  shares: Share[];
}

export interface SharedSettlement {
  id: string;
  groupId: string;
  fromUser: string;
  toUser: string;
  amount: Cents;
  date: ISODate;
}

// ——— Dividir ———

/** Partes iguales; los centavos que sobran van a los primeros de la lista. */
export function splitEqual(amount: Cents, userIds: readonly string[]): Share[] {
  if (userIds.length === 0) return [];
  const base = Math.floor(amount / userIds.length);
  let extra = amount - base * userIds.length;
  return userIds.map((userId) => {
    const add = extra > 0 ? 1 : 0;
    extra -= add;
    return { userId, amount: base + add };
  });
}

/**
 * Por porcentaje (en puntos base: 10000 = 100%). Reparto por residuo mayor:
 * la suma siempre da el total exacto.
 */
export function splitByPercent(
  amount: Cents,
  parts: readonly { userId: string; bp: number }[],
): Share[] {
  const raw = parts.map((p) => ({ userId: p.userId, exact: (amount * p.bp) / 10000 }));
  const floors = raw.map((r) => ({ userId: r.userId, amount: Math.floor(r.exact) }));
  let rest = amount - sumCents(floors.map((f) => f.amount));
  const order = raw
    .map((r, i) => ({ i, frac: r.exact - Math.floor(r.exact) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const o of order) {
    if (rest <= 0) break;
    const f = floors[o.i];
    if (f) f.amount += 1;
    rest -= 1;
  }
  return floors;
}

/** Error al dividir (o null). */
export function splitError(
  amount: Cents | null,
  type: SplitType,
  shares: readonly Share[],
  percents?: readonly { userId: string; bp: number }[],
): string | null {
  if (amount === null || amount <= 0) return 'Escribe el monto.';
  if (shares.length === 0) return 'Elige quién participa.';
  if (shares.some((s) => s.amount < 0)) return 'Revisa las partes.';
  if (type === 'porcentaje' && percents) {
    const total = percents.reduce((a, p) => a + p.bp, 0);
    if (total !== 10000) return 'Los porcentajes deben sumar 100%.';
  }
  if (sumCents(shares.map((s) => s.amount)) !== amount) return 'Las partes no suman el total.';
  return null;
}

// ——— Saldos ———

/** Saldo por persona (positivo: le deben). */
export function groupBalances(
  expenses: readonly SharedExpense[],
  settlements: readonly SharedSettlement[],
): Map<string, Cents> {
  const b = new Map<string, Cents>();
  const add = (id: string, v: Cents) => b.set(id, (b.get(id) ?? 0) + v);
  for (const e of expenses) {
    add(e.paidBy, e.amount);
    for (const s of e.shares) add(s.userId, -s.amount);
  }
  for (const s of settlements) {
    add(s.fromUser, s.amount);
    add(s.toUser, -s.amount);
  }
  return b;
}

export interface Debt {
  from: string;
  to: string;
  amount: Cents;
}

/** Quién le paga a quién, con el menor número de pagos (el que más debe paga al que más le deben). */
export function simplifyDebts(balances: ReadonlyMap<string, Cents>): Debt[] {
  const debtors = [...balances]
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));
  const creditors = [...balances]
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));
  const out: Debt[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    if (!d || !c) break;
    const amount = Math.min(d.v, c.v);
    if (amount > 0) out.push({ from: d.id, to: c.id, amount });
    d.v -= amount;
    c.v -= amount;
    if (d.v === 0) i++;
    if (c.v === 0) j++;
  }
  return out;
}

/** Lo que te deben y lo que debes en un grupo. */
export function myPosition(
  balances: ReadonlyMap<string, Cents>,
  me: string,
): { teDeben: Cents; debes: Cents } {
  const v = balances.get(me) ?? 0;
  return { teDeben: Math.max(0, v), debes: Math.max(0, -v) };
}

/** Deudas que te tocan, para mostrar "Juan te debe $450" / "Le debes $450 a Ana". */
export function myDebts(
  debts: readonly Debt[],
  me: string,
): { other: string; owesMe: boolean; amount: Cents }[] {
  return debts
    .filter((d) => d.from === me || d.to === me)
    .map((d) => ({ other: d.from === me ? d.to : d.from, owesMe: d.to === me, amount: d.amount }));
}

// ——— En tus finanzas ———

const inRange = (d: ISODate, r: PeriodRange) => d >= r.start && d <= r.end;

export interface SharedForPeriod {
  /** Movimiento en "En tu cuenta" este periodo: −pagado + cobrado − liquidado */
  net: Cents;
  /** Tu parte de cada gasto del periodo (para presupuestos) */
  myShares: { categorySlug: string | null; amount: Cents }[];
}

export function sharedForPeriod(
  expenses: readonly SharedExpense[],
  settlements: readonly SharedSettlement[],
  me: string,
  range: PeriodRange,
): SharedForPeriod {
  let net = 0;
  const myShares: SharedForPeriod['myShares'] = [];
  for (const e of expenses) {
    if (!inRange(e.date, range)) continue;
    if (e.paidBy === me) net -= e.amount;
    const mine = e.shares.find((s) => s.userId === me);
    if (mine && mine.amount > 0)
      myShares.push({ categorySlug: e.categorySlug, amount: mine.amount });
  }
  for (const s of settlements) {
    if (!inRange(s.date, range)) continue;
    if (s.fromUser === me) net -= s.amount;
    if (s.toUser === me) net += s.amount;
  }
  return { net, myShares };
}

/** Totales de todos tus grupos. */
export function sharedTotals(
  groups: readonly {
    expenses: readonly SharedExpense[];
    settlements: readonly SharedSettlement[];
  }[],
  me: string,
): { teDeben: Cents; debes: Cents } {
  let teDeben = 0;
  let debes = 0;
  for (const g of groups) {
    const p = myPosition(groupBalances(g.expenses, g.settlements), me);
    teDeben += p.teDeben;
    debes += p.debes;
  }
  return { teDeben, debes };
}

// ——— Resumen del grupo (Pro) ———

export interface GroupSummary {
  total: Cents;
  count: number;
  byPayer: { userId: string; amount: Cents }[];
  byCategory: { categorySlug: string | null; amount: Cents }[];
}

export function groupSummary(expenses: readonly SharedExpense[]): GroupSummary {
  const payer = new Map<string, Cents>();
  const cat = new Map<string | null, Cents>();
  for (const e of expenses) {
    payer.set(e.paidBy, (payer.get(e.paidBy) ?? 0) + e.amount);
    cat.set(e.categorySlug, (cat.get(e.categorySlug) ?? 0) + e.amount);
  }
  const desc = <K>(m: Map<K, Cents>) => [...m].sort((a, b) => b[1] - a[1]);
  return {
    total: sumCents(expenses.map((e) => e.amount)),
    count: expenses.length,
    byPayer: desc(payer).map(([userId, amount]) => ({ userId, amount })),
    byCategory: desc(cat).map(([categorySlug, amount]) => ({ categorySlug, amount })),
  };
}

// ——— Invitaciones ———

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Normaliza lo que escribe la persona: sin espacios ni guiones, en mayúsculas. */
export function normalizeInviteCode(text: string): string | null {
  const c = text.toUpperCase().replace(/[\s-]/g, '');
  if (c.length !== 8) return null;
  for (const ch of c) if (!CODE_CHARS.includes(ch)) return null;
  return c;
}

/** "ABCD2345" → "ABCD-2345" (más fácil de dictar). */
export function formatInviteCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
