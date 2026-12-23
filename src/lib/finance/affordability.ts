import { sumCents, type Cents } from '../money';
import {
  dueDateFor,
  installmentAmounts,
  statementCutFor,
  type CreditCard,
  type Statement,
} from './cards';
import { computePeriodSummary } from './summary';
import type { ISODate, SummaryInput } from './types';

/**
 * "¿Me alcanza?": cómo quedaría el Saldo libre con una compra, sin guardar nada.
 * - Efectivo/débito: sale de la cuenta hoy.
 * - Tarjeta: no toca este periodo, salvo que el estado donde cae se pague dentro de él.
 * - MSI: igual, solo con la primera mensualidad; además dice cuánto sube el pago mensual.
 */
export type AffordMode = 'efectivo' | 'tarjeta' | 'msi';

export interface AffordGoals {
  /** Lo que falta apartar este periodo según los planes de las metas con fecha */
  planRemaining: Cents;
  /** Total ahorrado en metas */
  saved: Cents;
}

export type GoalsImpact =
  | { kind: 'no'; amount: 0 }
  /** Te deja `amount` por debajo de lo que toca apartar este periodo */
  | { kind: 'plan'; amount: Cents }
  /** Tendrías que tomar `amount` de lo ahorrado en tus metas */
  | { kind: 'ahorro'; amount: Cents };

export interface AffordResult {
  valid: boolean;
  saldoBefore: Cents;
  saldoAfter: Cents;
  fits: boolean;
  shortfall: Cents;
  goals: GoalsImpact;
  card?: { cutDate: ISODate; dueDate: ISODate; statementAfter: Cents; dueThisPeriod: boolean };
  msi?: { monthly: Cents; months: number; before: Cents; after: Cents; firstCut: ISODate };
}

export function canIAfford(args: {
  input: SummaryInput;
  amount: Cents;
  mode: AffordMode;
  months?: number;
  card?: { card: CreditCard; statements: readonly Statement[] };
  goals?: AffordGoals;
  /** Lo que ya pagas al mes en MSI (todas las tarjetas) */
  msiMonthlyNow?: Cents;
}): AffordResult {
  const { input, amount, mode } = args;
  const before = computePeriodSummary(input).saldoLibre;
  const noGoals: GoalsImpact = { kind: 'no', amount: 0 };
  if (!(amount > 0)) {
    return {
      valid: false,
      saldoBefore: before,
      saldoAfter: before,
      fits: before >= 0,
      shortfall: 0,
      goals: noGoals,
    };
  }

  let after: Cents;
  let card: AffordResult['card'];
  let msi: AffordResult['msi'];

  if (mode === 'efectivo' || !args.card) {
    after = computePeriodSummary({
      ...input,
      transactions: [
        ...input.transactions,
        { id: '__alcanza__', type: 'gasto', amount, status: 'pagado', date: input.today },
      ],
    }).saldoLibre;
  } else {
    const c = args.card.card;
    const cutDate = statementCutFor(c.cutDay, input.today);
    const dueDate = dueDateFor(cutDate, c.dueDay);
    const months = mode === 'msi' ? Math.max(2, args.months ?? 2) : 1;
    const parts = installmentAmounts(amount, months);
    const charge = parts[0] ?? amount;
    const open = args.card.statements.find((s) => s.cutDate === cutDate);
    const dueThisPeriod = dueDate <= input.period.end;
    card = {
      cutDate,
      dueDate,
      statementAfter: (open?.total ?? 0) + charge,
      dueThisPeriod,
    };
    after = dueThisPeriod
      ? computePeriodSummary({ ...input, cardDues: (input.cardDues ?? 0) + charge }).saldoLibre
      : before;
    if (mode === 'msi') {
      const now = args.msiMonthlyNow ?? 0;
      msi = { monthly: charge, months, before: now, after: now + charge, firstCut: cutDate };
    }
  }

  let goals: GoalsImpact = noGoals;
  if (args.goals) {
    if (after < 0 && args.goals.saved > 0) {
      goals = { kind: 'ahorro', amount: Math.min(-after, args.goals.saved) };
    } else if (args.goals.planRemaining > 0 && after < args.goals.planRemaining) {
      goals = { kind: 'plan', amount: args.goals.planRemaining - Math.max(0, after) };
    }
  }

  return {
    valid: true,
    saldoBefore: before,
    saldoAfter: after,
    fits: after >= 0,
    shortfall: after < 0 ? -after : 0,
    goals,
    card,
    msi,
  };
}

/** Lo que falta apartar este periodo: Σ max(0, plan por periodo − lo ya apartado en el periodo). */
export function goalsPlanRemaining(
  goals: readonly { perPeriod: Cents | null; contributedThisPeriod: Cents }[],
): Cents {
  return sumCents(
    goals.map((g) => (g.perPeriod ? Math.max(0, g.perPeriod - g.contributedThisPeriod) : 0)),
  );
}
