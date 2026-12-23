import { pesos } from '../../money';
import { dailyTotals, periodReport } from '../insights';
import { computePeriodSummary, expenseImpact } from '../summary';
import type { FinanceTransaction, SummaryInput } from '../types';

const base = (txs: FinanceTransaction[], extra: Partial<SummaryInput> = {}): SummaryInput => ({
  period: { start: '2026-12-16', end: '2026-12-31' },
  today: '2026-12-20',
  incomeType: 'fijo',
  incomeEstimate: 0,
  carryover: 0,
  transactions: [
    {
      id: 'in',
      type: 'ingreso',
      amount: pesos(10000),
      status: 'pagado',
      date: '2026-12-16',
      incomeTag: 'fijo',
    },
    ...txs,
  ],
  variableTemplates: [
    { id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000), isActive: true },
  ],
  goalMovements: [],
  ...extra,
});

describe('tarjetas en el Saldo libre', () => {
  it('una compra con tarjeta no resta de "en tu cuenta"', () => {
    const s = computePeriodSummary(
      base([
        {
          id: 'c',
          type: 'gasto',
          amount: pesos(800),
          status: 'pagado',
          date: '2026-12-18',
          cardKind: 'compra',
        },
      ]),
    );
    expect(s.tengo).toBe(pesos(10000));
    expect(s.paidExpenses).toBe(0);
  });

  it('pero sí cuenta en el presupuesto de su categoría', () => {
    const s = computePeriodSummary(
      base([
        {
          id: 'c',
          type: 'gasto',
          amount: pesos(800),
          status: 'pagado',
          date: '2026-12-18',
          templateId: 'super',
          cardKind: 'compra',
        },
      ]),
    );
    expect(s.variables[0]?.spent).toBe(pesos(800));
    expect(s.variables[0]?.remaining).toBe(pesos(1200));
  });

  it('el pago de la tarjeta del periodo va en "por pagar"', () => {
    const s = computePeriodSummary(base([], { cardDues: pesos(1750) }));
    expect(s.committedCards).toBe(pesos(1750));
    expect(s.comprometido).toBe(pesos(2000) + pesos(1750));
    expect(s.saldoLibre).toBe(pesos(10000) - pesos(3750));
  });

  it('pagar la tarjeta sí sale de "en tu cuenta" y no toca presupuestos', () => {
    const s = computePeriodSummary(
      base([
        {
          id: 'p',
          type: 'gasto',
          amount: pesos(1000),
          status: 'pagado',
          date: '2026-12-28',
          cardKind: 'pago',
        },
      ]),
    );
    expect(s.tengo).toBe(pesos(9000));
    expect(s.variables[0]?.spent).toBe(0);
  });

  it('una compra con tarjeta descartada no cuenta en nada', () => {
    const s = computePeriodSummary(
      base([
        {
          id: 'c',
          type: 'gasto',
          amount: pesos(800),
          status: 'descartado',
          date: '2026-12-18',
          templateId: 'super',
          cardKind: 'compra',
        },
      ]),
    );
    expect(s.variables[0]?.spent).toBe(0);
  });

  it('sin tarjetas el resultado es el de siempre', () => {
    const s = computePeriodSummary(base([]));
    expect(s.committedCards).toBe(0);
    expect(s.saldoLibre).toBe(pesos(8000));
  });
});

describe('advertencia de gasto con tarjeta', () => {
  it('una compra suelta con tarjeta no mueve el Saldo libre de este periodo', () => {
    const input = base([], { cardDues: pesos(7500) });
    const impact = expenseImpact(input, { amount: pesos(5000), card: true });
    expect(impact.after).toBe(impact.before);
    expect(impact.exceeds).toBe(false);
  });

  it('en efectivo sí, y avisa si deja el Saldo libre en negativo', () => {
    const input = base([], { cardDues: pesos(7500) });
    const impact = expenseImpact(input, { amount: pesos(1000) });
    expect(impact.before).toBe(pesos(500));
    expect(impact.after).toBe(-pesos(500));
    expect(impact.exceeds).toBe(true);
    expect(impact.shortfall).toBe(pesos(500));
  });
});

describe('historial con tarjetas', () => {
  const txs: FinanceTransaction[] = [
    {
      id: 'c',
      type: 'gasto',
      amount: pesos(800),
      status: 'pagado',
      date: '2026-12-18',
      categoryId: 'super',
      cardKind: 'compra',
    },
    {
      id: 'p',
      type: 'gasto',
      amount: pesos(1000),
      status: 'pagado',
      date: '2026-12-28',
      categoryId: 'tarjetas',
      cardKind: 'pago',
    },
  ];

  it('las compras con tarjeta cuentan en su categoría; el pago de la tarjeta no (sería doble)', () => {
    const r = periodReport(txs, null, [
      { id: 'super', name: 'Súper', slug: 'super' },
      { id: 'tarjetas', name: 'Tarjetas', slug: 'tarjetas_prestamos' },
    ]);
    expect(r.expenses).toBe(pesos(800));
    expect(r.byCategory.map((c) => c.categoryId)).toEqual(['super']);
    const days = dailyTotals(txs, { start: '2026-12-16', end: '2026-12-31' });
    expect(days.find((d) => d.date === '2026-12-28')?.total).toBe(0);
  });
});
