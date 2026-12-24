import type { Cents } from '../money';

/** Fecha sin hora en formato ISO 'YYYY-MM-DD' (siempre en zona America/Monterrey). */
export type ISODate = string;

export type PeriodType = 'mensual' | 'quincenal';

export type PeriodConfig =
  | { type: 'mensual'; startDay: number }
  | { type: 'quincenal'; startDay1: number; startDay2: number };

export interface PeriodRange {
  start: ISODate;
  /** Inclusivo */
  end: ISODate;
}

export type Frequency =
  | 'semanal'
  | 'quincenal'
  | 'mensual'
  | 'bimestral'
  | 'trimestral'
  | 'semestral'
  | 'anual'
  | 'cada_n_meses';

export interface Schedule {
  frequency: Frequency;
  /** Día del mes de vencimiento (1–31). Si no existe en el mes, se usa el último día. */
  dueDay: number;
  /** Segundo día del mes para frecuencia quincenal. */
  dueDay2?: number | null;
  /** Primer vencimiento. Ningún vencimiento ocurre antes de esta fecha. */
  anchorDate: ISODate;
  /** Solo para 'cada_n_meses'. */
  everyNMonths?: number | null;
}

export type IncomeType = 'fijo' | 'variable';
export type IncomeTag =
  'fijo' | 'variable' | 'bono' | 'aguinaldo' | 'ptu' | 'venta' | 'freelance' | 'otro';

export type TransactionType = 'ingreso' | 'gasto' | 'ajuste';
export type StoredStatus = 'pendiente' | 'pagado' | 'descartado';
export type DisplayStatus = 'pendiente' | 'pagado' | 'vencido' | 'descartado';

export interface FinanceTransaction {
  id: string;
  type: TransactionType;
  /** ingreso/gasto positivo; ajuste con signo */
  amount: Cents;
  status: StoredStatus;
  date: ISODate;
  templateId?: string | null;
  categoryId?: string | null;
  incomeTag?: IncomeTag | null;
  note?: string | null;
  /**
   * Tarjeta de crédito: 'compra' = se pagó con tarjeta (no sale de la cuenta ese día, sí cuenta
   * en presupuestos y categorías); 'pago' = pago del estado de cuenta (sí sale de la cuenta, no es
   * un gasto de categoría).
   */
  cardKind?: CardTxKind | null;
}

export type CardTxKind = 'compra' | 'pago';

/**
 * fijo: mismo monto y fecha (renta, Netflix).
 * recibo: fecha fija y monto que cambia (luz, agua, gas); se estima.
 * variable: presupuesto que se gasta en muchas compras (súper, gasolina).
 */
export type TemplateKind = 'fijo' | 'recibo' | 'variable';

export interface FinanceTemplate {
  id: string;
  kind: TemplateKind;
  name: string;
  /** fijo: monto por vencimiento; recibo: monto capturado (primer estimado); variable: presupuesto por periodo */
  amount: Cents;
  categoryId?: string | null;
  groupId?: string | null;
  isAutopay?: boolean;
  isActive?: boolean;
  schedule?: Schedule | null;
}

export interface GoalMovement {
  id: string;
  goalId: string;
  amount: Cents;
  periodId?: string;
  createdAt?: string;
}

export interface FinanceGoal {
  id: string;
  name: string;
  targetAmount: Cents;
  targetDate?: ISODate | null;
}

export interface SummaryInput {
  period: PeriodRange;
  today: ISODate;
  incomeType: IncomeType;
  /** Variable: ingreso mínimo estimado del periodo. Fijo: se ignora (el ingreso es una transacción). */
  incomeEstimate: Cents;
  /** Sobrante aceptado del periodo anterior */
  carryover: Cents;
  transactions: readonly FinanceTransaction[];
  /** Plantillas variables activas (presupuestos) */
  variableTemplates: readonly FinanceTemplate[];
  /** Movimientos a metas del periodo (+ apartar, − retirar) */
  goalMovements: readonly GoalMovement[];
  /** Pagos de tarjeta que vencen en el periodo (o ya vencieron) y no se han pagado */
  cardDues?: Cents;
  /** Apartados de gastos anuales que faltan este periodo (Pro) */
  annualDue?: Cents;
  /** Movimientos de apartados anuales del periodo (+ apartar, − usar al pagar) */
  annualNet?: Cents;
  /** Préstamos: cuánto movieron "En tu cuenta" este periodo (prestar −, cobrar +, me prestaron +, abonar −) */
  loansNet?: Cents;
  /** Lo que falta pagar de lo que te prestaron con fecha dentro del periodo */
  loansDue?: Cents;
  /** Grupos: movimiento en "En tu cuenta" del periodo (−pagado por el grupo + cobrado − liquidado) */
  sharedNet?: Cents;
  /** Grupos: lo que debes (va en "Por pagar") */
  sharedDue?: Cents;
  /** Grupos: tu parte de cada gasto del periodo, ya cruzada con tus presupuestos */
  sharedSpend?: readonly { templateId: string | null; amount: Cents }[];
}

export interface VariableUsage {
  templateId: string;
  name: string;
  budget: Cents;
  spent: Cents;
  remaining: Cents;
  /** Cuánto se pasó del presupuesto (0 si no) */
  overBy: Cents;
  /** 0–100+ */
  percent: number;
}

export interface PeriodSummary {
  income: Cents;
  incomeFromTransactions: Cents;
  usesIncomeEstimate: boolean;
  carryover: Cents;
  adjustments: Cents;
  paidExpenses: Cents;
  goalsNet: Cents;
  /** Apartados anuales netos del periodo */
  annualNet: Cents;
  /** Préstamos del periodo (no son gasto ni ingreso) */
  loansNet: Cents;
  /** Grupos: movimiento en la cuenta del periodo */
  sharedNet: Cents;
  /** Tengo = ingresos + sobrante ± ajustes − gastos pagados − apartados netos ± préstamos */
  tengo: Cents;
  committedFixed: Cents;
  committedVariable: Cents;
  /** Pagos de tarjeta del periodo */
  committedCards: Cents;
  /** Lo que falta apartar este periodo para gastos anuales */
  committedAnnual: Cents;
  /** Préstamos que te hicieron y vencen en el periodo */
  committedLoans: Cents;
  /** Lo que debes en tus grupos */
  committedShared: Cents;
  /** Comprometido = fijos pendientes y vencidos + Σ max(0, presupuesto − gastado) */
  comprometido: Cents;
  /** Saldo libre = Tengo − Comprometido */
  saldoLibre: Cents;
  daysLeft: number;
  /** Saldo libre / días que faltan (incluye hoy); 0 si saldo libre ≤ 0 */
  perDay: Cents;
  variables: VariableUsage[];
}
