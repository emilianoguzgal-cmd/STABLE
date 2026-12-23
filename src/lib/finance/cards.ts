import { sumCents, type Cents } from '../money';
import { clampedDate, daysInMonth, monthIndex, parseISODate } from './dates';
import type { ISODate, PeriodRange } from './types';

/**
 * Tarjetas de crédito y meses sin intereses (MSI). Todo en centavos.
 *
 * - Una compra con tarjeta NO sale de "en tu cuenta" ese día; sí cuenta en presupuestos.
 * - Ciclo: día de compra ≤ día de corte → estado que corta ese mes; si no, el del mes siguiente.
 *   Si el día de corte no existe en el mes, se usa el último día.
 * - Estado = compras del ciclo + mensualidades MSI del ciclo + saldo que quedó del anterior.
 * - El pago aparece en "por pagar" del periodo donde cae la fecha límite, por el total.
 * - Pagar menos del total: lo que falta pasa al siguiente estado (con aviso de intereses).
 *   Los intereses no se calculan: el usuario los registra como gasto en "Recargos e intereses".
 */

export interface CreditCard {
  id: string;
  name: string;
  /** Día de corte (1–31) */
  cutDay: number;
  /** Día límite de pago (1–31) */
  dueDay: number;
  creditLimit?: Cents | null;
}

export interface CardPurchase {
  id: string;
  cardId: string;
  amount: Cents;
  date: ISODate;
  /** Meses sin intereses (2 o más). Vacío o 1 = compra de contado con tarjeta. */
  msiMonths?: number | null;
}

export interface CardPayment {
  id: string;
  cardId: string;
  amount: Cents;
  /** Fecha de corte del estado que se pagó */
  statementCut: ISODate;
  date: ISODate;
}

export interface StatementItem {
  purchaseId: string;
  amount: Cents;
  date: ISODate;
  kind: 'compra' | 'msi';
  number?: number;
  of?: number;
}

export interface Statement {
  cutDate: ISODate;
  dueDate: ISODate;
  /** Compras de contado del ciclo */
  purchases: Cents;
  /** Mensualidades MSI que caen en el ciclo */
  installments: Cents;
  /** Lo que quedó del estado anterior (negativo = saldo a favor) */
  previousBalance: Cents;
  total: Cents;
  paid: Cents;
  /** Ya se registró un pago (total, mínimo u otro): deja de estar por pagar. */
  settled: boolean;
  /** Lo que pasa al siguiente estado (solo si ya se pagó) */
  carry: Cents;
  /** Trae saldo sin pagar del estado anterior: el banco cobra intereses. */
  carriedWithInterest: boolean;
  items: StatementItem[];
}

const isMsi = (p: CardPurchase) => (p.msiMonths ?? 0) >= 2;

/** Fecha de corte de un mes (último día si el día no existe). */
function cutOfMonth(cutDay: number, year: number, month: number): ISODate {
  return clampedDate(year, month, cutDay);
}

/** Fecha de corte del estado en el que entra una compra hecha en `date`. */
export function statementCutFor(cutDay: number, date: ISODate): ISODate {
  const { year, month, day } = parseISODate(date);
  const cutThisMonth = Math.min(cutDay, daysInMonth(year, month));
  return day <= cutThisMonth
    ? cutOfMonth(cutDay, year, month)
    : cutOfMonth(cutDay, year, month + 1);
}

/** Fecha límite de pago de un estado: la primera fecha con `dueDay` después del corte. */
export function dueDateFor(cutDate: ISODate, dueDay: number): ISODate {
  const { year, month } = parseISODate(cutDate);
  const sameMonth = clampedDate(year, month, dueDay);
  return sameMonth > cutDate ? sameMonth : clampedDate(year, month + 1, dueDay);
}

/** N mensualidades iguales; los centavos que sobran van en la última. */
export function installmentAmounts(total: Cents, months: number): Cents[] {
  const n = Math.max(1, Math.floor(months));
  const base = Math.floor(total / n);
  const out = Array.from({ length: n }, () => base);
  out[n - 1] = total - base * (n - 1);
  return out;
}

export interface Installment {
  purchaseId: string;
  cutDate: ISODate;
  amount: Cents;
  number: number;
  of: number;
}

/** Mensualidades de una compra a MSI: la primera en el estado del ciclo de la compra. */
export function installmentSchedule(purchase: CardPurchase, cutDay: number): Installment[] {
  const months = Math.max(1, purchase.msiMonths ?? 1);
  const first = parseISODate(statementCutFor(cutDay, purchase.date));
  return installmentAmounts(purchase.amount, months).map((amount, i) => ({
    purchaseId: purchase.id,
    cutDate: cutOfMonth(cutDay, first.year, first.month + i),
    amount,
    number: i + 1,
    of: months,
  }));
}

/**
 * Estados de cuenta de una tarjeta, del primero con movimientos hasta el abierto hoy
 * (o hasta la última mensualidad MSI, si es después).
 */
export function buildStatements(
  card: CreditCard,
  purchases: readonly CardPurchase[],
  payments: readonly CardPayment[],
  today: ISODate,
): Statement[] {
  const own = purchases.filter((p) => p.cardId === card.id);
  const ownPayments = payments.filter((p) => p.cardId === card.id);
  const items = new Map<ISODate, StatementItem[]>();
  const push = (cut: ISODate, item: StatementItem) => {
    const list = items.get(cut) ?? [];
    list.push(item);
    items.set(cut, list);
  };

  for (const p of own) {
    if (!isMsi(p)) {
      push(statementCutFor(card.cutDay, p.date), {
        purchaseId: p.id,
        amount: p.amount,
        date: p.date,
        kind: 'compra',
      });
    }
  }
  for (const p of own.filter(isMsi)) {
    for (const inst of installmentSchedule(p, card.cutDay)) {
      push(inst.cutDate, {
        purchaseId: p.id,
        amount: inst.amount,
        date: p.date,
        kind: 'msi',
        number: inst.number,
        of: inst.of,
      });
    }
  }

  const openCut = statementCutFor(card.cutDay, today);
  const cuts = [openCut, ...items.keys(), ...ownPayments.map((p) => p.statementCut)];
  const first = cuts.reduce((a, b) => (a < b ? a : b));
  const last = cuts.reduce((a, b) => (a > b ? a : b));

  const out: Statement[] = [];
  let carry = 0;
  const { year, month } = parseISODate(first);
  for (let i = 0; monthIndex(cutOfMonth(card.cutDay, year, month + i)) <= monthIndex(last); i++) {
    const cutDate = cutOfMonth(card.cutDay, year, month + i);
    const list = [...(items.get(cutDate) ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const purchasesTotal = sumCents(list.filter((x) => x.kind === 'compra').map((x) => x.amount));
    const installmentsTotal = sumCents(list.filter((x) => x.kind === 'msi').map((x) => x.amount));
    const paidList = ownPayments.filter((p) => p.statementCut === cutDate);
    const paid = sumCents(paidList.map((p) => p.amount));
    const total = carry + purchasesTotal + installmentsTotal;
    const settled = paidList.length > 0;
    const thisCarry = settled ? total - paid : 0;
    out.push({
      cutDate,
      dueDate: dueDateFor(cutDate, card.dueDay),
      purchases: purchasesTotal,
      installments: installmentsTotal,
      previousBalance: carry,
      total,
      paid,
      settled,
      carry: thisCarry,
      carriedWithInterest: carry > 0,
      items: list,
    });
    carry = thisCarry;
  }
  return out;
}

export interface PaymentOutcome {
  /** Lo que pasa al siguiente estado */
  carry: Cents;
  /** Pagó menos del total: avisar que habrá intereses */
  interestWarning: boolean;
}

export function paymentOutcome(statementTotal: Cents, amount: Cents): PaymentOutcome {
  const carry = Math.max(0, statementTotal - amount);
  return { carry, interestWarning: carry > 0 };
}

export interface CardDue {
  cardId: string;
  cardName: string;
  cutDate: ISODate;
  dueDate: ISODate;
  amount: Cents;
}

/**
 * Pagos de tarjeta que van en "por pagar" de un periodo: estados sin pagar cuya fecha
 * límite cae en el periodo (o ya pasó: siguen debiéndose).
 */
export function cardDuesForPeriod(
  cards: readonly { card: CreditCard; statements: readonly Statement[] }[],
  period: PeriodRange,
): CardDue[] {
  const out: CardDue[] = [];
  for (const { card, statements } of cards) {
    for (const s of statements) {
      if (!s.settled && s.total > 0 && s.dueDate <= period.end) {
        out.push({
          cardId: card.id,
          cardName: card.name,
          cutDate: s.cutDate,
          dueDate: s.dueDate,
          amount: s.total,
        });
      }
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Lo que se debe en la tarjeta: estados sin pagar (incluido el abierto y MSI futuros). */
export function cardOwed(statements: readonly Statement[]): Cents {
  return sumCents(statements.filter((s) => !s.settled && s.total > 0).map((s) => s.total));
}

/** Estado sin pagar más próximo a vencer (el que se paga ahora). */
export function nextStatementToPay(statements: readonly Statement[]): Statement | undefined {
  return statements.find((s) => !s.settled && s.total > 0);
}

export interface MsiPlan {
  purchaseId: string;
  cardId: string;
  date: ISODate;
  total: Cents;
  monthly: Cents;
  totalMonths: number;
  remainingMonths: number;
  remainingAmount: Cents;
  lastCut: ISODate;
}

export interface ActiveMsi {
  /** Cuánto pagas al mes en MSI (mensualidades del estado abierto de cada tarjeta) */
  monthlyTotal: Cents;
  byCard: { cardId: string; monthly: Cents; plans: number }[];
  plans: MsiPlan[];
}

/** Vista "MSI activos": mensualidades que aún no cortan. */
export function activeMsi(
  cards: readonly CreditCard[],
  purchases: readonly CardPurchase[],
  today: ISODate,
): ActiveMsi {
  const plans: MsiPlan[] = [];
  for (const card of cards) {
    const openCut = statementCutFor(card.cutDay, today);
    for (const p of purchases.filter((x) => x.cardId === card.id && isMsi(x))) {
      const sched = installmentSchedule(p, card.cutDay);
      const remaining = sched.filter((i) => i.cutDate >= openCut);
      const next = remaining[0];
      if (!next) continue;
      plans.push({
        purchaseId: p.id,
        cardId: card.id,
        date: p.date,
        total: p.amount,
        monthly: next.cutDate === openCut ? next.amount : 0,
        totalMonths: sched.length,
        remainingMonths: remaining.length,
        remainingAmount: sumCents(remaining.map((i) => i.amount)),
        lastCut: sched[sched.length - 1]?.cutDate ?? next.cutDate,
      });
    }
  }
  const byCard = cards
    .map((c) => {
      const own = plans.filter((p) => p.cardId === c.id);
      return { cardId: c.id, monthly: sumCents(own.map((p) => p.monthly)), plans: own.length };
    })
    .filter((c) => c.plans > 0);
  return { monthlyTotal: sumCents(byCard.map((c) => c.monthly)), byCard, plans };
}
