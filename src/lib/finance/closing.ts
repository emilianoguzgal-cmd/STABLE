import { sumCents, type Cents } from '../money';
import { dueAmount, isScheduledKind, type BillPayment } from './bills';
import { dueDatesInRange } from './schedule';
import type {
  FinanceTemplate,
  FinanceTransaction,
  IncomeTag,
  IncomeType,
  ISODate,
  PeriodRange,
  StoredStatus,
  TransactionType,
} from './types';

/** Llaves de idempotencia: la base tiene unique(user_id, dedupe_key). */
/** Por id de periodo: si el usuario cambia el tipo de periodo, el ingreso no se duplica. */
export const incomeDedupeKey = (periodId: string) => `income:${periodId}`;
export const templateDedupeKey = (templateId: string, date: ISODate) => `tpl:${templateId}:${date}`;

export interface GeneratedItem {
  type: TransactionType;
  amount: Cents;
  status: StoredStatus;
  date: ISODate;
  incomeTag: IncomeTag | null;
  templateId: string | null;
  categoryId: string | null;
  dedupeKey: string;
}

/**
 * Lo que se crea al iniciar un periodo:
 *  - el ingreso fijo (solo si el ingreso es FIJO y > 0), al inicio del periodo;
 *  - un PENDIENTE por cada vencimiento de cada plantilla fija activa dentro del periodo.
 * Es determinista: las llaves no cambian, así que insertarlo varias veces no duplica.
 */
export function generatePeriodItems(args: {
  period: PeriodRange;
  periodId: string;
  templates: readonly FinanceTemplate[];
  incomeType: IncomeType;
  incomeAmount: Cents;
  /** Recibos pagados por plantilla, para estimar recibos variables. */
  billHistory?: Readonly<Record<string, readonly BillPayment[]>>;
}): GeneratedItem[] {
  const out: GeneratedItem[] = [];
  if (args.incomeType === 'fijo' && args.incomeAmount > 0) {
    out.push({
      type: 'ingreso',
      amount: args.incomeAmount,
      status: 'pagado',
      date: args.period.start,
      incomeTag: 'fijo',
      templateId: null,
      categoryId: null,
      dedupeKey: incomeDedupeKey(args.periodId),
    });
  }
  const dues: GeneratedItem[] = [];
  for (const t of args.templates) {
    if (!isScheduledKind(t.kind) || t.isActive === false || !t.schedule) continue;
    for (const date of dueDatesInRange(t.schedule, args.period.start, args.period.end)) {
      dues.push({
        type: 'gasto',
        amount: dueAmount(t, date, args.billHistory?.[t.id]),
        status: 'pendiente',
        date,
        incomeTag: null,
        templateId: t.id,
        categoryId: t.categoryId ?? null,
        dedupeKey: templateDedupeKey(t.id, date),
      });
    }
  }
  dues.sort((a, b) =>
    a.date === b.date ? a.dedupeKey.localeCompare(b.dedupeKey) : a.date < b.date ? -1 : 1,
  );
  return [...out, ...dues];
}

/** Domiciliados: pendientes cuya fecha ya llegó → se marcan pagados solos. */
export function autopayToMark(
  transactions: readonly FinanceTransaction[],
  templates: readonly FinanceTemplate[],
  today: ISODate,
): string[] {
  const autopay = new Set(templates.filter((t) => t.isAutopay).map((t) => t.id));
  return transactions
    .filter(
      (t) =>
        t.type === 'gasto' &&
        t.status === 'pendiente' &&
        t.date <= today &&
        !!t.templateId &&
        autopay.has(t.templateId),
    )
    .map((t) => t.id);
}

/** Sobrante a ofrecer al cerrar: lo que quedó en "Tengo" de los periodos sin cerrar (si es > 0). */
export function computeCarryover(previousTengo: readonly Cents[]): Cents {
  return Math.max(0, sumCents(previousTengo));
}
