import { pesos } from '../../money';
import {
  loanBalance,
  loanReminders,
  loansByPerson,
  loansDueInPeriod,
  loansNetForPeriod,
  loanStatus,
  loanTotals,
  paymentError,
  type Loan,
  type LoanPayment,
} from '../loans';
import { planNotifications } from '../notifications';
import { computePeriodSummary } from '../summary';
import type { FinanceTransaction, SummaryInput } from '../types';

const P = 'p1';
const period = { start: '2026-12-16', end: '2026-12-31' };

const loan = (o: Partial<Loan> = {}): Loan => ({
  id: 'l1',
  direction: 'le_preste',
  person: 'Juan',
  amount: pesos(500),
  date: '2026-12-20',
  dueDate: null,
  note: null,
  periodId: P,
  ...o,
});
let k = 0;
const pay = (loanId: string, amount: number, periodId = P): LoanPayment => ({
  id: `pay${++k}`,
  loanId,
  amount,
  date: '2026-12-22',
  periodId,
});

// En tu cuenta $6,000 (ingreso de 6,000) y nada más
const summaryWith = (loans: Loan[], payments: LoanPayment[]) => {
  const input: SummaryInput = {
    period,
    today: '2026-12-24',
    incomeType: 'fijo',
    incomeEstimate: 0,
    carryover: 0,
    transactions: [
      {
        id: 'i',
        type: 'ingreso',
        amount: pesos(6000),
        status: 'pagado',
        date: '2026-12-16',
        incomeTag: 'fijo',
      },
    ] as FinanceTransaction[],
    variableTemplates: [],
    goalMovements: [],
    loansNet: loansNetForPeriod(loans, payments, P),
    loansDue: loansDueInPeriod(loans, payments, period),
  };
  return computePeriodSummary(input);
};

describe('casos del megaprompt', () => {
  it('prestar $500 con $6,000 deja $5,500 y "Te deben $500"', () => {
    const l = [loan()];
    const s = summaryWith(l, []);
    expect(s.tengo).toBe(pesos(5500));
    expect(loanTotals(l, []).teDeben).toBe(pesos(500));
    // No es gasto ni ingreso
    expect(s.paidExpenses).toBe(0);
    expect(s.income).toBe(pesos(6000));
    // Saldo libre cuadra: Tengo − Comprometido
    expect(s.saldoLibre).toBe(s.tengo - s.comprometido);
    expect(s.saldoLibre).toBe(pesos(5500));
  });

  it('abono de $200 deja $5,700 y "Te deben $300"', () => {
    const l = [loan()];
    const p = [pay('l1', pesos(200))];
    const s = summaryWith(l, p);
    expect(s.tengo).toBe(pesos(5700));
    expect(loanTotals(l, p).teDeben).toBe(pesos(300));
    expect(s.income).toBe(pesos(6000));
    expect(s.saldoLibre).toBe(s.tengo - s.comprometido);
  });
});

describe('me prestaron', () => {
  const debt = loan({ id: 'd1', direction: 'me_prestaron', person: 'Mamá', amount: pesos(300) });

  it('entra a En tu cuenta y aparece en Debes, sin ser ingreso', () => {
    const s = summaryWith([debt], []);
    expect(s.tengo).toBe(pesos(6300));
    expect(s.income).toBe(pesos(6000));
    expect(loanTotals([debt], []).debes).toBe(pesos(300));
    expect(s.committedLoans).toBe(0);
    expect(s.saldoLibre).toBe(pesos(6300));
  });

  it('con fecha de pago dentro del periodo cuenta en Por pagar (Saldo libre no sube)', () => {
    const d = { ...debt, dueDate: '2026-12-30' };
    const s = summaryWith([d], []);
    expect(s.tengo).toBe(pesos(6300));
    expect(s.committedLoans).toBe(pesos(300));
    expect(s.saldoLibre).toBe(pesos(6000));
  });

  it('fecha después del periodo: no cuenta en Por pagar', () => {
    expect(loansDueInPeriod([{ ...debt, dueDate: '2027-01-05' }], [], period)).toBe(0);
  });

  it('vencido de antes también cuenta en Por pagar', () => {
    expect(loansDueInPeriod([{ ...debt, dueDate: '2026-12-01' }], [], period)).toBe(pesos(300));
  });

  it('abonar sale de En tu cuenta y baja Por pagar; Saldo libre igual', () => {
    const d = { ...debt, dueDate: '2026-12-30' };
    const p = [pay('d1', pesos(100))];
    const s = summaryWith([d], p);
    expect(s.tengo).toBe(pesos(6200));
    expect(s.committedLoans).toBe(pesos(200));
    expect(s.saldoLibre).toBe(pesos(6000));
    expect(loanTotals([d], p).debes).toBe(pesos(200));
  });
});

describe('periodos', () => {
  it('solo cuenta lo que pasó en el periodo', () => {
    const old = loan({ periodId: 'antes' });
    expect(loansNetForPeriod([old], [], P)).toBe(0);
    // Abono en este periodo de un préstamo de antes: regresa a la cuenta ahora
    expect(loansNetForPeriod([old], [pay('l1', pesos(200))], P)).toBe(pesos(200));
  });
});

describe('saldos y estado', () => {
  it('abonos parciales y pagado', () => {
    const l = loan();
    expect(loanBalance(l, [pay('l1', pesos(200)), pay('l1', pesos(300))])).toBe(0);
    expect(loanStatus(l, [pay('l1', pesos(500))], '2026-12-24')).toBe('pagado');
  });
  it('vencido si pasó la fecha esperada', () => {
    expect(loanStatus(loan({ dueDate: '2026-12-23' }), [], '2026-12-24')).toBe('vencido');
    expect(loanStatus(loan({ dueDate: '2026-12-24' }), [], '2026-12-24')).toBe('pendiente');
  });
  it('no deja abonar más de lo que falta', () => {
    const l = loan();
    expect(paymentError(l, [], pesos(600))).toBe('Es más de lo que falta.');
    expect(paymentError(l, [], 0)).toBe('Escribe el monto.');
    expect(paymentError(l, [], null)).toBe('Escribe el monto.');
    expect(paymentError(l, [], pesos(500))).toBeNull();
  });
});

describe('lista por persona', () => {
  it('agrupa sin importar mayúsculas y pone primero a quien tiene saldo', () => {
    const list = loansByPerson(
      [
        loan({ id: 'a', person: 'Ana', amount: pesos(100) }),
        loan({ id: 'b', person: 'juan ', amount: pesos(500) }),
        loan({ id: 'c', person: 'Juan', direction: 'me_prestaron', amount: pesos(200) }),
      ],
      [pay('a', pesos(100))],
    );
    expect(list.map((g) => g.person)).toEqual(['juan', 'Ana']);
    expect(list[0]).toMatchObject({ teDeben: pesos(500), debes: pesos(200) });
    expect(list[0]?.loans).toHaveLength(2);
  });
});

describe('recordatorios', () => {
  it('sin montos y solo con saldo', () => {
    const r = loanReminders(
      [
        loan({ dueDate: '2026-12-26' }),
        loan({ id: 'x', direction: 'me_prestaron', person: 'Mamá', dueDate: '2026-12-27' }),
        loan({ id: 'y', dueDate: '2026-12-28' }),
      ],
      [pay('y', pesos(500))],
    );
    expect(r).toEqual([
      { date: '2026-12-26', text: 'Hoy Juan quedó de pagarte.' },
      { date: '2026-12-27', text: 'Hoy toca pagarle a Mamá.' },
    ]);
    expect(r.some((x) => /\$|\d{3}/.test(x.text))).toBe(false);
  });

  it('entran al plan de 1 notificación al día', () => {
    const plan = planNotifications({
      from: '2026-12-24',
      nowMinutes: 8 * 60,
      days: 4,
      dues: [{ date: '2026-12-26', name: 'Renta', isSubscription: false }],
      periodEnd: '2026-12-31',
      pendingInPeriod: 0,
      nextPeriodStart: '2027-01-01',
      goalMilestones: [],
      weeklyReview: false,
      loanReminders: [{ date: '2026-12-26', text: 'Hoy Juan quedó de pagarte.' }],
    });
    const on26 = plan.filter((p) => p.date === '2026-12-26');
    expect(on26).toHaveLength(1);
    // Primero el vencimiento, luego el préstamo, en un solo aviso
    expect(on26[0]?.body).toMatch(/Renta[\s\S]*Juan/);
  });
});
