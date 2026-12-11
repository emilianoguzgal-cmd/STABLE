import { pesos } from '../../money';
import { billHistoryOf, estimateBill, reestimatePendingBills } from '../bills';
import { generatePeriodItems } from '../closing';
import { projectDues } from '../schedule';
import { computePeriodSummary } from '../summary';
import type { FinanceTemplate, FinanceTransaction } from '../types';

const luz: FinanceTemplate = {
  id: 'luz',
  kind: 'recibo',
  name: 'Luz CFE',
  amount: pesos(400), // lo que capturó el usuario
  schedule: { frequency: 'bimestral', dueDay: 20, anchorDate: '2026-01-20' },
};

const paid = (date: string, amount: number, templateId = 'luz'): FinanceTransaction => ({
  id: `${templateId}-${date}`,
  type: 'gasto',
  amount: pesos(amount),
  status: 'pagado',
  date,
  templateId,
});

describe('estimado de un recibo variable', () => {
  it('el primer recibo usa el monto que capturó el usuario', () => {
    expect(estimateBill({ dueDate: '2026-03-20', history: [], fallback: pesos(400) })).toBe(
      pesos(400),
    );
  });

  it('sin el mismo bimestre del año anterior: promedio de los últimos 3 recibos', () => {
    const history = billHistoryOf('luz', [
      paid('2026-01-20', 300), // el más viejo, queda fuera
      paid('2026-03-20', 400),
      paid('2026-05-20', 500),
      paid('2026-07-20', 900),
    ]);
    // (400 + 500 + 900) / 3 = 600
    expect(estimateBill({ dueDate: '2026-09-20', history, fallback: pesos(1) })).toBe(pesos(600));
  });

  it('con menos de 3 recibos promedia los que haya', () => {
    const history = billHistoryOf('luz', [paid('2026-03-20', 400), paid('2026-05-20', 500)]);
    expect(estimateBill({ dueDate: '2026-07-20', history, fallback: pesos(1) })).toBe(pesos(450));
  });

  it('si existe, usa el recibo del mismo bimestre del año anterior (la luz sube en verano)', () => {
    const history = billHistoryOf('luz', [
      paid('2025-07-18', 1200), // julio–agosto 2025: mismo bimestre
      paid('2026-03-20', 400),
      paid('2026-05-20', 500),
    ]);
    // Vence en agosto 2026 → bimestre julio–agosto
    expect(estimateBill({ dueDate: '2026-08-05', history, fallback: pesos(1) })).toBe(pesos(1200));
  });

  it('dos recibos en el mismo bimestre del año anterior (mensual): promedio de ambos', () => {
    const history = billHistoryOf('luz', [paid('2025-07-10', 1000), paid('2025-08-10', 1400)]);
    expect(estimateBill({ dueDate: '2026-07-10', history, fallback: pesos(1) })).toBe(pesos(1200));
  });

  it('el historial ignora pendientes, descartados, otros gastos y montos en 0', () => {
    const history = billHistoryOf('luz', [
      paid('2026-03-20', 400),
      { ...paid('2026-05-20', 999), status: 'pendiente' },
      { ...paid('2026-05-21', 999), status: 'descartado' },
      paid('2026-05-22', 999, 'agua'),
      paid('2026-05-23', 0),
    ]);
    expect(history).toEqual([{ date: '2026-03-20', amount: pesos(400) }]);
  });

  it('redondea a centavos enteros', () => {
    const history = [
      { date: '2026-01-01', amount: 100 },
      { date: '2026-02-01', amount: 100 },
      { date: '2026-03-01', amount: 101 },
    ];
    expect(estimateBill({ dueDate: '2026-04-01', history, fallback: 1 })).toBe(100);
  });
});

describe('generación de recibos variables', () => {
  it('el recibo pendiente se crea con el monto estimado', () => {
    const items = generatePeriodItems({
      period: { start: '2026-09-16', end: '2026-09-30' },
      periodId: 'p',
      templates: [luz],
      incomeType: 'variable',
      incomeAmount: 0,
      billHistory: { luz: [{ date: '2026-07-20', amount: pesos(900) }] },
    });
    expect(items).toEqual([
      expect.objectContaining({ amount: pesos(900), date: '2026-09-20', status: 'pendiente' }),
    ]);
  });

  it('sin historial usa el monto capturado', () => {
    const items = generatePeriodItems({
      period: { start: '2026-09-16', end: '2026-09-30' },
      periodId: 'p',
      templates: [luz],
      incomeType: 'variable',
      incomeAmount: 0,
    });
    expect(items[0]?.amount).toBe(pesos(400));
  });

  it('las proyecciones usan el estimado', () => {
    const dues = projectDues({
      from: '2026-09-01',
      to: '2026-09-30',
      templates: [luz],
      transactions: [paid('2026-07-20', 900)],
    });
    expect(dues).toEqual([
      { date: '2026-09-20', templateId: 'luz', txId: null, amount: pesos(900) },
    ]);
  });
});

describe('Comprometido con recibos variables', () => {
  const base = {
    period: { start: '2026-09-16', end: '2026-09-30' },
    today: '2026-09-17',
    incomeType: 'fijo' as const,
    incomeEstimate: 0,
    carryover: 0,
    variableTemplates: [luz],
    goalMovements: [],
  };
  const income: FinanceTransaction = {
    id: 'i',
    type: 'ingreso',
    amount: pesos(10000),
    status: 'pagado',
    date: '2026-09-16',
  };

  it('pendiente cuenta con el estimado y no como presupuesto', () => {
    const s = computePeriodSummary({
      ...base,
      transactions: [income, { ...paid('2026-09-20', 900), status: 'pendiente' }],
    });
    expect(s.committedFixed).toBe(pesos(900));
    expect(s.committedVariable).toBe(0);
    expect(s.variables).toEqual([]);
  });

  it('pagado cuenta el monto real y deja de estar comprometido', () => {
    const s = computePeriodSummary({
      ...base,
      transactions: [income, paid('2026-09-20', 1050)],
    });
    expect(s.comprometido).toBe(0);
    expect(s.tengo).toBe(pesos(10000 - 1050));
  });
});

describe('re-estimar recibos pendientes después de pagar uno', () => {
  it('actualiza solo los pendientes de ese recibo cuyo estimado cambió', () => {
    const txs: FinanceTransaction[] = [
      paid('2026-07-20', 900),
      paid('2026-09-20', 1500), // recién pagado con el monto real
      { ...paid('2026-11-20', 900), id: 'pend-luz', status: 'pendiente' },
      { ...paid('2026-11-21', 300, 'agua'), id: 'pend-agua', status: 'pendiente' },
    ];
    expect(reestimatePendingBills({ template: luz, transactions: txs })).toEqual([
      { id: 'pend-luz', amount: pesos(1200) },
    ]);
  });

  it('no toca nada si el estimado no cambia', () => {
    const txs: FinanceTransaction[] = [
      paid('2026-07-20', 900),
      { ...paid('2026-09-20', 900), id: 'p', status: 'pendiente' },
    ];
    expect(reestimatePendingBills({ template: luz, transactions: txs })).toEqual([]);
  });
});
