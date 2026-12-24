import * as Crypto from 'expo-crypto';

import { nowIso, offlineWrite, registerCacheRule } from '@/features/offline/runtime';
import {
  loansDueInPeriod,
  loansNetForPeriod,
  type Loan,
  type LoanDirection,
  type LoanPayment,
  type PeriodRange,
} from '@/lib/finance';
import { assertCents, type Cents } from '@/lib/money';
import type { Tables } from '@/lib/supabase/database.types';
import { supabase } from '@/lib/supabase/client';

export type LoanRow = Tables<'loans'>;
export type LoanPaymentRow = Tables<'loan_payments'>;

export const loanKeys = {
  loans: ['loans'] as const,
  payments: ['loanPayments'] as const,
};

// Sin internet: lo recién creado aparece en las listas al momento
registerCacheRule('loans', loanKeys.loans, () => ({ list: () => true }));
registerCacheRule('loan_payments', loanKeys.payments, () => ({ list: () => true }));

export const toLoan = (r: LoanRow): Loan => ({
  id: r.id,
  direction: r.direction as LoanDirection,
  person: r.person,
  amount: r.amount,
  date: r.date,
  dueDate: r.due_date,
  note: r.note,
  periodId: r.period_id,
});

export const toLoanPayment = (r: LoanPaymentRow): LoanPayment => ({
  id: r.id,
  loanId: r.loan_id,
  amount: r.amount,
  date: r.date,
  periodId: r.period_id,
});

/** Lo que entra al resumen del periodo: movimiento en la cuenta y lo que falta pagar. */
export function loansForSummary(
  state: { loans: readonly Loan[]; payments: readonly LoanPayment[] },
  periodId: string,
  range: PeriodRange,
): { loansNet: Cents; loansDue: Cents } {
  return {
    loansNet: loansNetForPeriod(state.loans, state.payments, periodId),
    loansDue: loansDueInPeriod(state.loans, state.payments, range),
  };
}

/** Para el cierre (fuera de React): cuánto movieron los préstamos la cuenta en ese periodo. */
export async function loadLoansNet(periodId: string): Promise<Cents> {
  const [loans, payments] = await Promise.all([
    supabase.from('loans').select('*'),
    supabase.from('loan_payments').select('*').eq('period_id', periodId),
  ]);
  // Si la tabla aún no existe en la base, no hay préstamos
  if (loans.error || payments.error || !loans.data || !payments.data) return 0;
  return loansNetForPeriod(loans.data.map(toLoan), payments.data.map(toLoanPayment), periodId);
}

// ——— Cambios (van a la cola: funcionan sin internet) ———

export async function createLoan(args: {
  userId: string;
  periodId: string;
  direction: LoanDirection;
  person: string;
  amount: Cents;
  date: string;
  dueDate: string | null;
  note: string | null;
}): Promise<LoanRow> {
  const at = nowIso();
  const row: LoanRow = {
    id: Crypto.randomUUID(),
    user_id: args.userId,
    period_id: args.periodId,
    direction: args.direction,
    person: args.person.trim(),
    amount: assertCents(args.amount),
    date: args.date,
    due_date: args.dueDate,
    note: args.note?.trim() || null,
    created_at: at,
    updated_at: at,
  };
  await offlineWrite({ kind: 'insert', table: 'loans', row });
  return row;
}

export async function updateLoan(
  id: string,
  patch: Partial<Pick<LoanRow, 'person' | 'amount' | 'due_date' | 'note'>>,
): Promise<void> {
  await offlineWrite({ kind: 'update', table: 'loans', rowId: id, patch });
}

export async function deleteLoan(id: string): Promise<void> {
  await offlineWrite({ kind: 'delete', table: 'loans', rowId: id });
}

export async function addLoanPayment(args: {
  userId: string;
  periodId: string;
  loanId: string;
  amount: Cents;
  date: string;
}): Promise<void> {
  const row: LoanPaymentRow = {
    id: Crypto.randomUUID(),
    user_id: args.userId,
    period_id: args.periodId,
    loan_id: args.loanId,
    amount: assertCents(args.amount),
    date: args.date,
    created_at: nowIso(),
  };
  await offlineWrite({ kind: 'insert', table: 'loan_payments', row });
}

export async function deleteLoanPayment(id: string): Promise<void> {
  await offlineWrite({ kind: 'delete', table: 'loan_payments', rowId: id });
}
