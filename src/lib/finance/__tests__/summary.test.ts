import { pesos } from '../../money';
import { computePeriodSummary, expenseImpact, periodIncome } from '../summary';
import type { FinanceTransaction, SummaryInput } from '../types';

let n = 0;
const tx = (p: Partial<FinanceTransaction> & Pick<FinanceTransaction, 'type' | 'amount'>) =>
  ({ id: `t${++n}`, status: 'pagado', date: '2026-11-20', ...p }) as FinanceTransaction;

const base = (over: Partial<SummaryInput> = {}): SummaryInput => ({
  period: { start: '2026-11-16', end: '2026-11-30' },
  today: '2026-11-28',
  incomeType: 'fijo',
  incomeEstimate: 0,
  carryover: 0,
  transactions: [],
  variableTemplates: [],
  goalMovements: [],
  ...over,
});

describe('caso obligatorio', () => {
  it('quincenal 10,000 / pagados 6,000 / fijo pendiente 1,500 / variable 2,000 con 800 / apartado 500', () => {
    const input = base({
      transactions: [
        tx({ type: 'ingreso', amount: pesos(10000), incomeTag: 'fijo', date: '2026-11-16' }),
        // 5,200 de gastos pagados + 800 contra el variable = 6,000 pagados
        tx({ type: 'gasto', amount: pesos(5200), templateId: 'renta' }),
        tx({ type: 'gasto', amount: pesos(800), templateId: 'super' }),
        tx({ type: 'gasto', amount: pesos(1500), status: 'pendiente', templateId: 'luz' }),
      ],
      variableTemplates: [{ id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000) }],
      goalMovements: [{ id: 'g1', goalId: 'meta', amount: pesos(500) }],
    });
    const r = computePeriodSummary(input);
    expect(r.tengo).toBe(pesos(3500));
    expect(r.comprometido).toBe(pesos(2700));
    expect(r.saldoLibre).toBe(pesos(800));
    expect(r.paidExpenses).toBe(pesos(6000));
    expect(r.committedFixed).toBe(pesos(1500));
    expect(r.committedVariable).toBe(pesos(1200));
    // 3 días (28, 29, 30): 80,000 / 3 = 26,666 centavos (hacia abajo)
    expect(r.daysLeft).toBe(3);
    expect(r.perDay).toBe(26666);
  });
});

describe('Tengo', () => {
  it('suma sobrante y ajustes (+ y −)', () => {
    const r = computePeriodSummary(
      base({
        carryover: pesos(1000),
        transactions: [
          tx({ type: 'ingreso', amount: pesos(10000), incomeTag: 'fijo' }),
          tx({ type: 'ajuste', amount: pesos(250), note: 'Encontré efectivo' }),
          tx({ type: 'ajuste', amount: -pesos(100), note: 'Gasto sin anotar' }),
        ],
      }),
    );
    expect(r.adjustments).toBe(pesos(150));
    expect(r.tengo).toBe(pesos(11150));
  });

  it('retirar de una meta regresa el dinero', () => {
    const r = computePeriodSummary(
      base({
        transactions: [tx({ type: 'ingreso', amount: pesos(5000), incomeTag: 'fijo' })],
        goalMovements: [
          { id: 'a', goalId: 'm', amount: pesos(1000) },
          { id: 'b', goalId: 'm', amount: -pesos(400) },
        ],
      }),
    );
    expect(r.goalsNet).toBe(pesos(600));
    expect(r.tengo).toBe(pesos(4400));
  });

  it('ignora transacciones descartadas', () => {
    const r = computePeriodSummary(
      base({
        transactions: [
          tx({ type: 'ingreso', amount: pesos(5000), incomeTag: 'fijo' }),
          tx({ type: 'gasto', amount: pesos(700), status: 'descartado' }),
        ],
      }),
    );
    expect(r.tengo).toBe(pesos(5000));
    expect(r.comprometido).toBe(0);
  });
});

describe('Comprometido', () => {
  it('los vencidos siguen contando como comprometido', () => {
    const r = computePeriodSummary(
      base({
        transactions: [
          tx({ type: 'gasto', amount: pesos(300), status: 'pendiente', date: '2026-11-20' }),
          tx({ type: 'gasto', amount: pesos(200), status: 'pendiente', date: '2026-11-29' }),
        ],
      }),
    );
    expect(r.committedFixed).toBe(pesos(500));
  });

  it('un variable que se pasó del presupuesto no resta negativo', () => {
    const r = computePeriodSummary(
      base({
        transactions: [tx({ type: 'gasto', amount: pesos(2500), templateId: 'super' })],
        variableTemplates: [
          { id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000) },
          { id: 'gas', kind: 'variable', name: 'Gasolina', amount: pesos(1000) },
        ],
      }),
    );
    expect(r.committedVariable).toBe(pesos(1000));
    const superUsage = r.variables.find((v) => v.templateId === 'super');
    expect(superUsage?.remaining).toBe(0);
    expect(superUsage?.percent).toBe(125);
    expect(superUsage?.overBy).toBe(pesos(500));
  });

  it('ignora plantillas variables inactivas', () => {
    const r = computePeriodSummary(
      base({
        variableTemplates: [
          { id: 'x', kind: 'variable', name: 'X', amount: pesos(1000), isActive: false },
        ],
      }),
    );
    expect(r.committedVariable).toBe(0);
  });
});

describe('Saldo libre y por día', () => {
  it('por día es 0 si el saldo libre es negativo', () => {
    const r = computePeriodSummary(
      base({
        transactions: [
          tx({ type: 'ingreso', amount: pesos(1000), incomeTag: 'fijo' }),
          tx({ type: 'gasto', amount: pesos(1500), status: 'pendiente' }),
        ],
      }),
    );
    expect(r.saldoLibre).toBe(-pesos(500));
    expect(r.perDay).toBe(0);
  });

  it('por día es 0 si el saldo libre es exactamente 0', () => {
    expect(computePeriodSummary(base()).perDay).toBe(0);
  });
});

describe('ingreso', () => {
  it('fijo: la suma de ingresos registrados (incluye extras)', () => {
    const r = periodIncome('fijo', pesos(9999), [
      tx({ type: 'ingreso', amount: pesos(10000), incomeTag: 'fijo' }),
      tx({ type: 'ingreso', amount: pesos(3000), incomeTag: 'aguinaldo' }),
    ]);
    expect(r.income).toBe(pesos(13000));
    expect(r.usesEstimate).toBe(false);
  });

  it('variable: usa el mínimo estimado mientras lo real sea menor', () => {
    const r = periodIncome('variable', pesos(8000), [
      tx({ type: 'ingreso', amount: pesos(5000), incomeTag: 'variable' }),
    ]);
    expect(r.income).toBe(pesos(8000));
    expect(r.usesEstimate).toBe(true);
  });

  it('variable: lo real reemplaza al estimado cuando lo supera', () => {
    const r = periodIncome('variable', pesos(8000), [
      tx({ type: 'ingreso', amount: pesos(5000), incomeTag: 'variable' }),
      tx({ type: 'ingreso', amount: pesos(4500), incomeTag: 'variable' }),
    ]);
    expect(r.income).toBe(pesos(9500));
    expect(r.usesEstimate).toBe(false);
  });

  it('variable: los extras (bono, PTU…) se suman aparte y no cambian el estimado', () => {
    const r = periodIncome('variable', pesos(8000), [
      tx({ type: 'ingreso', amount: pesos(5000), incomeTag: 'variable' }),
      tx({ type: 'ingreso', amount: pesos(1000), incomeTag: 'bono' }),
      tx({ type: 'ingreso', amount: pesos(2000), incomeTag: 'ptu' }),
    ]);
    expect(r.income).toBe(pesos(11000));
  });

  it('variable sin estimado ni ingresos = 0', () => {
    expect(periodIncome('variable', 0, []).income).toBe(0);
  });

  it('en el resumen, el variable usa el estimado', () => {
    const r = computePeriodSummary(base({ incomeType: 'variable', incomeEstimate: pesos(7000) }));
    expect(r.income).toBe(pesos(7000));
    expect(r.usesIncomeEstimate).toBe(true);
    expect(r.tengo).toBe(pesos(7000));
  });
});

describe('impacto de un gasto nuevo', () => {
  const input = base({
    transactions: [
      tx({ type: 'ingreso', amount: pesos(10000), incomeTag: 'fijo' }),
      tx({ type: 'gasto', amount: pesos(6000) }),
      tx({ type: 'gasto', amount: pesos(1500), status: 'pendiente', templateId: 'luz' }),
      tx({ type: 'gasto', amount: pesos(800), templateId: 'super' }),
    ],
    variableTemplates: [{ id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000) }],
  });
  // Tengo 3,200; Comprometido 2,700; Saldo libre 500

  it('gasto suelto mayor al saldo libre: advierte con el faltante', () => {
    const r = expenseImpact(input, { amount: pesos(700) });
    expect(r.before).toBe(pesos(500));
    expect(r.after).toBe(-pesos(200));
    expect(r.exceeds).toBe(true);
    expect(r.shortfall).toBe(pesos(200));
  });

  it('gasto dentro del presupuesto variable no mueve el saldo libre', () => {
    const r = expenseImpact(input, { amount: pesos(500), templateId: 'super' });
    expect(r.after).toBe(pesos(500));
    expect(r.exceeds).toBe(false);
    expect(r.shortfall).toBe(0);
  });

  it('gasto que rebasa el presupuesto variable: solo lo que rebasa', () => {
    const r = expenseImpact(input, { amount: pesos(1500), templateId: 'super' });
    expect(r.after).toBe(pesos(200));
    expect(r.exceeds).toBe(false);
  });

  it('pagar un fijo pendiente por su monto no mueve el saldo libre', () => {
    const r = expenseImpact(input, { amount: pesos(1500), payingPendingAmount: pesos(1500) });
    expect(r.after).toBe(pesos(500));
  });

  it('pagar un fijo pendiente por más de lo esperado resta la diferencia', () => {
    const r = expenseImpact(input, { amount: pesos(1700), payingPendingAmount: pesos(1500) });
    expect(r.after).toBe(pesos(300));
  });
});
