import { divFloor, percentOf, sumCents, type Cents } from '../money';
import { daysRemaining } from './period';
import type {
  FinanceTransaction,
  IncomeTag,
  IncomeType,
  PeriodSummary,
  SummaryInput,
  VariableUsage,
} from './types';

/** Etiquetas que cuentan como el ingreso "base" (fijo o variable); el resto son extras. */
const BASE_TAGS: ReadonlySet<IncomeTag> = new Set<IncomeTag>(['fijo', 'variable']);

const active = (t: FinanceTransaction) => t.status !== 'descartado';

/** Gasto que sale de la cuenta: todo menos las compras con tarjeta (se pagan después). */
export const isCashExpense = (t: FinanceTransaction) =>
  t.type === 'gasto' && t.cardKind !== 'compra';

/** Gasto de categoría (lo que se gastó en algo): todo menos el pago de la tarjeta. */
export const isCategorySpend = (t: FinanceTransaction) =>
  t.type === 'gasto' && t.cardKind !== 'pago';

/**
 * Ingreso del periodo.
 * - Fijo: suma de ingresos registrados (el fijo se crea solo al inicio + extras).
 * - Variable: max(estimado, ingresos base reales) + extras (bono, aguinaldo, PTU…).
 */
export function periodIncome(
  incomeType: IncomeType,
  estimate: Cents,
  transactions: readonly FinanceTransaction[],
): { income: Cents; fromTransactions: Cents; usesEstimate: boolean } {
  const incomes = transactions.filter((t) => t.type === 'ingreso' && t.status === 'pagado');
  const fromTransactions = sumCents(incomes.map((t) => t.amount));
  if (incomeType === 'fijo') {
    return { income: fromTransactions, fromTransactions, usesEstimate: false };
  }
  // Ingresos base (reales del variable); los extras con etiqueta se suman aparte
  const isBase = (t: FinanceTransaction) => (t.incomeTag ? BASE_TAGS.has(t.incomeTag) : true);
  const base = sumCents(incomes.filter(isBase).map((t) => t.amount));
  const extras = fromTransactions - base;
  const usesEstimate = estimate > base;
  return {
    income: Math.max(estimate, base) + extras,
    fromTransactions,
    usesEstimate,
  };
}

export function variableUsage(input: SummaryInput): VariableUsage[] {
  return input.variableTemplates
    .filter((t) => t.kind === 'variable' && t.isActive !== false)
    .map((t) => {
      const spent =
        sumCents(
          input.transactions
            .filter(
              (x) =>
                x.type === 'gasto' &&
                x.status === 'pagado' &&
                x.templateId === t.id &&
                x.cardKind !== 'pago',
            )
            .map((x) => x.amount),
        ) +
        // Tu parte de los gastos compartidos (aunque otro haya pagado)
        sumCents(
          (input.sharedSpend ?? []).filter((x) => x.templateId === t.id).map((x) => x.amount),
        );
      return {
        templateId: t.id,
        name: t.name,
        budget: t.amount,
        spent,
        remaining: Math.max(0, t.amount - spent),
        overBy: Math.max(0, spent - t.amount),
        percent: percentOf(spent, t.amount),
      };
    });
}

/**
 * Fórmulas del periodo:
 *  Tengo        = ingresos + sobrante aceptado ± ajustes − gastos pagados − apartados netos a metas
 *                 ± préstamos del periodo (prestar −, cobrar +, me prestaron +, abonar −)
 *                 ± grupos (lo que pagaste por el grupo −, lo que te liquidaron +, lo que liquidaste −)
 *  Comprometido = fijos pendientes y vencidos + Σ max(0, presupuesto variable − gastado)
 *                 + tarjetas + apartados anuales + préstamos que debes con fecha en el periodo
 *                 + lo que debes en tus grupos
 *  Saldo libre  = Tengo − Comprometido
 *  Por día      = Saldo libre / días que faltan (incluye hoy); 0 si Saldo libre ≤ 0
 */
export function computePeriodSummary(input: SummaryInput): PeriodSummary {
  const txs = input.transactions.filter(active);
  const inc = periodIncome(input.incomeType, input.incomeEstimate, txs);

  const adjustments = sumCents(
    txs.filter((t) => t.type === 'ajuste' && t.status === 'pagado').map((t) => t.amount),
  );
  const paidExpenses = sumCents(
    txs.filter((t) => isCashExpense(t) && t.status === 'pagado').map((t) => t.amount),
  );
  const goalsNet = sumCents(input.goalMovements.map((m) => m.amount));

  const annualNet = input.annualNet ?? 0;
  const loansNet = input.loansNet ?? 0;
  const sharedNet = input.sharedNet ?? 0;
  const tengo =
    inc.income +
    input.carryover +
    adjustments -
    paidExpenses -
    goalsNet -
    annualNet +
    loansNet +
    sharedNet;

  const committedFixed = sumCents(
    txs.filter((t) => t.type === 'gasto' && t.status === 'pendiente').map((t) => t.amount),
  );
  const variables = variableUsage({ ...input, transactions: txs });
  const committedVariable = sumCents(variables.map((v) => v.remaining));
  const committedCards = Math.max(0, input.cardDues ?? 0);
  const committedAnnual = Math.max(0, input.annualDue ?? 0);
  const committedLoans = Math.max(0, input.loansDue ?? 0);
  const committedShared = Math.max(0, input.sharedDue ?? 0);
  const comprometido =
    committedFixed +
    committedVariable +
    committedCards +
    committedAnnual +
    committedLoans +
    committedShared;

  const saldoLibre = tengo - comprometido;
  const daysLeft = daysRemaining(input.period, input.today);
  const perDay = saldoLibre > 0 ? divFloor(saldoLibre, Math.max(1, daysLeft)) : 0;

  return {
    income: inc.income,
    incomeFromTransactions: inc.fromTransactions,
    usesIncomeEstimate: inc.usesEstimate,
    carryover: input.carryover,
    adjustments,
    paidExpenses,
    goalsNet,
    annualNet,
    loansNet,
    sharedNet,
    tengo,
    committedFixed,
    committedVariable,
    committedCards,
    committedAnnual,
    committedLoans,
    committedShared,
    comprometido,
    saldoLibre,
    daysLeft,
    perDay,
    variables,
  };
}

export interface ExpenseDraft {
  amount: Cents;
  templateId?: string | null;
  /** Si se está pagando un fijo pendiente, su monto esperado (ya estaba comprometido). */
  payingPendingAmount?: Cents;
  /** Se paga con tarjeta de crédito: no sale de la cuenta este periodo. */
  card?: boolean;
}

export interface ExpenseImpact {
  before: Cents;
  after: Cents;
  exceeds: boolean;
  /** Faltante: cuánto quedaría en negativo */
  shortfall: Cents;
}

/** Cómo cambiaría el Saldo libre si se registra este gasto. */
export function expenseImpact(input: SummaryInput, draft: ExpenseDraft): ExpenseImpact {
  const before = computePeriodSummary(input).saldoLibre;
  const txs: FinanceTransaction[] = [
    ...input.transactions,
    {
      id: '__nuevo__',
      type: 'gasto',
      amount: draft.amount,
      status: 'pagado',
      date: input.today,
      templateId: draft.templateId ?? null,
      cardKind: draft.card ? 'compra' : null,
    },
  ];
  if (draft.payingPendingAmount !== undefined) {
    // El pendiente deja de estar comprometido al pagarse
    txs.push({
      id: '__libera__',
      type: 'gasto',
      amount: -draft.payingPendingAmount,
      status: 'pendiente',
      date: input.today,
    });
  }
  const after = computePeriodSummary({ ...input, transactions: txs }).saldoLibre;
  const exceeds = after < 0 && after < before;
  return { before, after, exceeds, shortfall: exceeds ? -after : 0 };
}
