/**
 * Préstamos personales (montos en centavos). Sin React.
 *
 * - "Le presté $500 a Juan": sale de "En tu cuenta" y aparece en "Te deben".
 *   Cuando Juan abona, regresa a "En tu cuenta". Nunca es gasto ni ingreso.
 * - "Me prestaron $300": entra a "En tu cuenta" y aparece en "Debes".
 *   Si tiene fecha de pago dentro del periodo, lo que falta cuenta en "Por pagar".
 *   Al abonar, sale de "En tu cuenta".
 */
import { sumCents, type Cents } from '../money';
import type { ISODate, PeriodRange } from './types';

export type LoanDirection = 'le_preste' | 'me_prestaron';

export interface Loan {
  id: string;
  direction: LoanDirection;
  person: string;
  amount: Cents;
  date: ISODate;
  dueDate: ISODate | null;
  note: string | null;
  periodId: string;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  amount: Cents;
  date: ISODate;
  periodId: string;
}

export function paidOf(loanId: string, payments: readonly LoanPayment[]): Cents {
  return sumCents(payments.filter((p) => p.loanId === loanId).map((p) => p.amount));
}

/** Lo que falta (nunca negativo). */
export function loanBalance(loan: Loan, payments: readonly LoanPayment[]): Cents {
  return Math.max(0, loan.amount - paidOf(loan.id, payments));
}

export type LoanStatus = 'pagado' | 'pendiente' | 'vencido';

export function loanStatus(
  loan: Loan,
  payments: readonly LoanPayment[],
  today: ISODate,
): LoanStatus {
  if (loanBalance(loan, payments) === 0) return 'pagado';
  if (loan.dueDate && loan.dueDate < today) return 'vencido';
  return 'pendiente';
}

/**
 * Cuánto movieron los préstamos "En tu cuenta" en un periodo:
 * prestar (−), cobrar abono (+), que te presten (+), abonar a lo que debes (−).
 */
export function loansNetForPeriod(
  loans: readonly Loan[],
  payments: readonly LoanPayment[],
  periodId: string,
): Cents {
  const byId = new Map(loans.map((l) => [l.id, l]));
  let net = 0;
  for (const l of loans) {
    if (l.periodId !== periodId) continue;
    net += l.direction === 'le_preste' ? -l.amount : l.amount;
  }
  for (const p of payments) {
    if (p.periodId !== periodId) continue;
    const l = byId.get(p.loanId);
    if (!l) continue;
    net += l.direction === 'le_preste' ? p.amount : -p.amount;
  }
  return net;
}

/**
 * "Por pagar": lo que falta de lo que te prestaron con fecha de pago hasta el fin del periodo
 * (incluye lo vencido, como los gastos fijos).
 */
export function loansDueInPeriod(
  loans: readonly Loan[],
  payments: readonly LoanPayment[],
  period: PeriodRange,
): Cents {
  return sumCents(
    loans
      .filter(
        (l) => l.direction === 'me_prestaron' && l.dueDate !== null && l.dueDate <= period.end,
      )
      .map((l) => loanBalance(l, payments)),
  );
}

export interface LoanTotals {
  teDeben: Cents;
  debes: Cents;
}

export function loanTotals(loans: readonly Loan[], payments: readonly LoanPayment[]): LoanTotals {
  let teDeben = 0;
  let debes = 0;
  for (const l of loans) {
    const b = loanBalance(l, payments);
    if (l.direction === 'le_preste') teDeben += b;
    else debes += b;
  }
  return { teDeben, debes };
}

export interface PersonLoans extends LoanTotals {
  person: string;
  loans: Loan[];
}

/** Lista por persona: primero quien tiene saldo, luego por nombre. Mismo nombre sin importar mayúsculas. */
export function loansByPerson(
  loans: readonly Loan[],
  payments: readonly LoanPayment[],
): PersonLoans[] {
  const groups = new Map<string, PersonLoans>();
  for (const l of loans) {
    const key = l.person.trim().toLocaleLowerCase('es-MX');
    const g = groups.get(key) ?? { person: l.person.trim(), loans: [], teDeben: 0, debes: 0 };
    g.loans.push(l);
    const b = loanBalance(l, payments);
    if (l.direction === 'le_preste') g.teDeben += b;
    else g.debes += b;
    groups.set(key, g);
  }
  const list = [...groups.values()];
  for (const g of list) g.loans.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return list.sort((a, b) => {
    const open = (x: PersonLoans) => (x.teDeben + x.debes > 0 ? 0 : 1);
    return open(a) - open(b) || a.person.localeCompare(b.person, 'es-MX');
  });
}

/** Error al abonar (o null si está bien). */
export function paymentError(
  loan: Loan,
  payments: readonly LoanPayment[],
  amount: Cents | null,
): string | null {
  if (amount === null || amount <= 0) return 'Escribe el monto.';
  const balance = loanBalance(loan, payments);
  if (amount > balance) return 'Es más de lo que falta.';
  return null;
}

/** Recordatorio en la fecha esperada (sin montos). */
export function loanReminders(
  loans: readonly Loan[],
  payments: readonly LoanPayment[],
): { date: ISODate; text: string }[] {
  return loans
    .filter((l) => l.dueDate !== null && loanBalance(l, payments) > 0)
    .map((l) => ({
      date: l.dueDate as ISODate,
      text:
        l.direction === 'me_prestaron'
          ? `Hoy toca pagarle a ${l.person.trim()}.`
          : `Hoy ${l.person.trim()} quedó de pagarte.`,
    }));
}
