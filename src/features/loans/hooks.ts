import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { withPending } from '@/features/offline/runtime';
import { loanTotals, type Loan, type LoanPayment } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { loanKeys, toLoan, toLoanPayment, type LoanPaymentRow, type LoanRow } from './data';

export { loansForSummary } from './data';

export function useLoanRows() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: loanKeys.loans,
    enabled: !!userId,
    queryFn: async (): Promise<LoanRow[]> =>
      withPending(
        'loans',
        must(await supabase.from('loans').select('*').order('date', { ascending: false })),
      ),
  });
}

export function useLoanPaymentRows() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: loanKeys.payments,
    enabled: !!userId,
    queryFn: async (): Promise<LoanPaymentRow[]> =>
      withPending(
        'loan_payments',
        must(await supabase.from('loan_payments').select('*').order('date', { ascending: false })),
      ),
  });
}

export interface LoansState {
  loading: boolean;
  loans: Loan[];
  payments: LoanPayment[];
  teDeben: Cents;
  debes: Cents;
}

/** Préstamos y abonos (desde la caché si no hay internet). */
export function useLoans(): LoansState {
  const loans = useLoanRows();
  const payments = useLoanPaymentRows();
  return useMemo(() => {
    const l = (loans.data ?? []).map(toLoan);
    const p = (payments.data ?? []).map(toLoanPayment);
    // Sin la tabla (o sin datos aún) no hay préstamos: no bloquea el resumen
    const loading =
      (loans.isLoading && !loans.isError) || (payments.isLoading && !payments.isError);
    return { loading, loans: l, payments: p, ...loanTotals(l, p) };
  }, [
    loans.data,
    loans.isLoading,
    loans.isError,
    payments.data,
    payments.isLoading,
    payments.isError,
  ]);
}
