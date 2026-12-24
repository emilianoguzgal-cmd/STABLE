import { pesos } from '../../money';
import {
  formatInviteCode,
  groupBalances,
  groupSummary,
  myDebts,
  myPosition,
  normalizeInviteCode,
  sharedForPeriod,
  sharedTotals,
  simplifyDebts,
  splitByPercent,
  splitEqual,
  splitError,
  type SharedExpense,
  type SharedSettlement,
} from '../shared';
import { computePeriodSummary } from '../summary';
import type { FinanceTransaction, SummaryInput } from '../types';

const range = { start: '2026-12-16', end: '2026-12-31' };
let n = 0;
const exp = (
  o: Partial<SharedExpense> & Pick<SharedExpense, 'paidBy' | 'amount' | 'shares'>,
): SharedExpense => ({
  id: `e${++n}`,
  groupId: 'g',
  description: 'Súper',
  categorySlug: 'super',
  date: '2026-12-20',
  splitType: 'igual',
  ...o,
});
const settle = (
  fromUser: string,
  toUser: string,
  amount: number,
  date = '2026-12-22',
): SharedSettlement => ({
  id: `s${++n}`,
  groupId: 'g',
  fromUser,
  toUser,
  amount,
  date,
});

describe('dividir', () => {
  it('partes iguales con centavos que sobran', () => {
    expect(splitEqual(1000, ['a', 'b', 'c'])).toEqual([
      { userId: 'a', amount: 334 },
      { userId: 'b', amount: 333 },
      { userId: 'c', amount: 333 },
    ]);
    expect(splitEqual(pesos(900), ['yo', 'juan'])).toEqual([
      { userId: 'yo', amount: pesos(450) },
      { userId: 'juan', amount: pesos(450) },
    ]);
  });

  it('por porcentaje siempre suma el total', () => {
    const s = splitByPercent(1001, [
      { userId: 'a', bp: 3333 },
      { userId: 'b', bp: 3333 },
      { userId: 'c', bp: 3334 },
    ]);
    expect(s.reduce((a, x) => a + x.amount, 0)).toBe(1001);
    expect(
      splitByPercent(pesos(1000), [
        { userId: 'a', bp: 7000 },
        { userId: 'b', bp: 3000 },
      ]),
    ).toEqual([
      { userId: 'a', amount: pesos(700) },
      { userId: 'b', amount: pesos(300) },
    ]);
  });

  it('errores', () => {
    expect(splitError(null, 'igual', [])).toBe('Escribe el monto.');
    expect(splitError(100, 'igual', [])).toBe('Elige quién participa.');
    expect(
      splitError(100, 'monto', [
        { userId: 'a', amount: 60 },
        { userId: 'b', amount: 30 },
      ]),
    ).toBe('Las partes no suman el total.');
    expect(
      splitError(100, 'porcentaje', [{ userId: 'a', amount: 100 }], [{ userId: 'a', bp: 9000 }]),
    ).toBe('Los porcentajes deben sumar 100%.');
    expect(splitError(100, 'igual', splitEqual(100, ['a', 'b']))).toBeNull();
  });
});

describe('saldos y quién debe a quién', () => {
  it('"Juan te debe $450"', () => {
    const e = [
      exp({ paidBy: 'yo', amount: pesos(900), shares: splitEqual(pesos(900), ['yo', 'juan']) }),
    ];
    const b = groupBalances(e, []);
    expect(myPosition(b, 'yo')).toEqual({ teDeben: pesos(450), debes: 0 });
    expect(myDebts(simplifyDebts(b), 'yo')).toEqual([
      { other: 'juan', owesMe: true, amount: pesos(450) },
    ]);
  });

  it('simplifica: 3 personas, menos pagos', () => {
    // A pagó 300 por los 3, B pagó 300 por los 3, C nada → C debe 200 (100 a A y 100 a B)
    const all = ['a', 'b', 'c'];
    const e = [
      exp({ paidBy: 'a', amount: 30000, shares: splitEqual(30000, all) }),
      exp({ paidBy: 'b', amount: 30000, shares: splitEqual(30000, all) }),
    ];
    const debts = simplifyDebts(groupBalances(e, []));
    expect(debts).toEqual([
      { from: 'c', to: 'a', amount: 10000 },
      { from: 'c', to: 'b', amount: 10000 },
    ]);
  });

  it('cadena A→B→C se simplifica a A→C', () => {
    const e = [
      exp({ paidBy: 'b', amount: 100, shares: [{ userId: 'a', amount: 100 }] }),
      exp({ paidBy: 'c', amount: 100, shares: [{ userId: 'b', amount: 100 }] }),
    ];
    expect(simplifyDebts(groupBalances(e, []))).toEqual([{ from: 'a', to: 'c', amount: 100 }]);
  });

  it('liquidar deja el saldo en cero', () => {
    const e = [
      exp({ paidBy: 'yo', amount: pesos(900), shares: splitEqual(pesos(900), ['yo', 'juan']) }),
    ];
    const b = groupBalances(e, [settle('juan', 'yo', pesos(450))]);
    expect(myPosition(b, 'yo')).toEqual({ teDeben: 0, debes: 0 });
    expect(simplifyDebts(b)).toEqual([]);
  });

  it('totales de varios grupos', () => {
    const g1 = {
      expenses: [exp({ paidBy: 'yo', amount: 200, shares: splitEqual(200, ['yo', 'x']) })],
      settlements: [],
    };
    const g2 = {
      expenses: [exp({ paidBy: 'x', amount: 300, shares: splitEqual(300, ['yo', 'x']) })],
      settlements: [],
    };
    expect(sharedTotals([g1, g2], 'yo')).toEqual({ teDeben: 100, debes: 150 });
  });
});

describe('en tus finanzas (Saldo libre)', () => {
  const base = (over: Partial<SummaryInput>): SummaryInput => ({
    period: range,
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
    variableTemplates: [{ id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000) }],
    goalMovements: [],
    ...over,
  });
  const withShared = (expenses: SharedExpense[], settlements: SharedSettlement[] = []) => {
    const p = sharedForPeriod(expenses, settlements, 'yo', range);
    const pos = myPosition(groupBalances(expenses, settlements), 'yo');
    return computePeriodSummary(
      base({
        sharedNet: p.net,
        sharedDue: pos.debes,
        sharedSpend: p.myShares.map((s) => ({
          templateId: s.categorySlug === 'super' ? 'super' : null,
          amount: s.amount,
        })),
      }),
    );
  };

  it('sin grupos: base', () => {
    const s = computePeriodSummary(base({}));
    expect(s.tengo).toBe(pesos(6000));
    expect(s.saldoLibre).toBe(pesos(4000)); // 6,000 − 2,000 del súper
  });

  it('yo pagué $900 entre 2: sale $900, mi parte $450 va al Súper, $450 en "Te deben"', () => {
    const s = withShared([
      exp({ paidBy: 'yo', amount: pesos(900), shares: splitEqual(pesos(900), ['yo', 'juan']) }),
    ]);
    expect(s.tengo).toBe(pesos(5100));
    expect(s.variables[0]?.spent).toBe(pesos(450));
    expect(s.paidExpenses).toBe(0);
    // Mi parte salió del presupuesto (no baja el Saldo libre); lo de Juan sí, hasta que pague
    expect(s.saldoLibre).toBe(pesos(4000) - pesos(450));
    expect(s.saldoLibre).toBe(s.tengo - s.comprometido);
  });

  it('Juan me liquida $450: regresa a la cuenta y el Saldo libre vuelve', () => {
    const e = [
      exp({ paidBy: 'yo', amount: pesos(900), shares: splitEqual(pesos(900), ['yo', 'juan']) }),
    ];
    const s = withShared(e, [settle('juan', 'yo', pesos(450))]);
    expect(s.tengo).toBe(pesos(5550));
    expect(s.saldoLibre).toBe(pesos(4000));
  });

  it('Juan pagó $900 entre 2: mi parte $450 cuenta en Súper y en "Por pagar"; la cuenta no cambia', () => {
    const s = withShared([
      exp({ paidBy: 'juan', amount: pesos(900), shares: splitEqual(pesos(900), ['yo', 'juan']) }),
    ]);
    expect(s.tengo).toBe(pesos(6000));
    expect(s.variables[0]?.spent).toBe(pesos(450));
    expect(s.committedShared).toBe(pesos(450));
    expect(s.saldoLibre).toBe(pesos(4000));
  });

  it('yo le liquido a Juan: sale de la cuenta y baja "Por pagar"; Saldo libre igual', () => {
    const e = [
      exp({ paidBy: 'juan', amount: pesos(900), shares: splitEqual(pesos(900), ['yo', 'juan']) }),
    ];
    const s = withShared(e, [settle('yo', 'juan', pesos(450))]);
    expect(s.tengo).toBe(pesos(5550));
    expect(s.committedShared).toBe(0);
    expect(s.saldoLibre).toBe(pesos(4000));
  });

  it('gastos fuera del periodo no cuentan en la cuenta ni en presupuestos', () => {
    const p = sharedForPeriod(
      [
        exp({
          paidBy: 'yo',
          amount: 100,
          date: '2026-12-01',
          shares: splitEqual(100, ['yo', 'x']),
        }),
      ],
      [],
      'yo',
      range,
    );
    expect(p).toEqual({ net: 0, myShares: [] });
  });
});

describe('resumen e invitación', () => {
  it('resumen del grupo', () => {
    const s = groupSummary([
      exp({ paidBy: 'a', amount: 300, shares: [], categorySlug: 'super' }),
      exp({ paidBy: 'b', amount: 500, shares: [], categorySlug: 'comida_fuera' }),
      exp({ paidBy: 'a', amount: 400, shares: [], categorySlug: 'super' }),
    ]);
    expect(s.total).toBe(1200);
    expect(s.byPayer).toEqual([
      { userId: 'a', amount: 700 },
      { userId: 'b', amount: 500 },
    ]);
    expect(s.byCategory[0]).toEqual({ categorySlug: 'super', amount: 700 });
  });

  it('código de invitación', () => {
    expect(normalizeInviteCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(normalizeInviteCode('ABCD234')).toBeNull();
    expect(normalizeInviteCode('ABCD2340')).toBeNull(); // sin 0 (se confunde con O)
    expect(formatInviteCode('ABCD2345')).toBe('ABCD-2345');
  });
});
