import { pesos } from '../../money';
import { buildInsights, dailyTotals, periodReport } from '../insights';
import type { FinanceTransaction } from '../types';

let n = 0;
const g = (categoryId: string, amount: number, p: Partial<FinanceTransaction> = {}) =>
  ({
    id: `x${++n}`,
    type: 'gasto',
    amount,
    status: 'pagado',
    date: '2026-11-20',
    categoryId,
    ...p,
  }) as FinanceTransaction;
const inc = (amount: number): FinanceTransaction => ({
  id: `i${++n}`,
  type: 'ingreso',
  amount,
  status: 'pagado',
  date: '2026-11-16',
  incomeTag: 'fijo',
});

const categories = [
  { id: 'comida', name: 'Comida fuera' },
  { id: 'super', name: 'Súper' },
  { id: 'rec', name: 'Recargos e intereses', slug: 'recargos' },
];
const period = { start: '2026-11-16', end: '2026-11-30' };

describe('resumen del periodo', () => {
  it('ingresos, gastos, sobrante y % vs anterior por categoría', () => {
    const r = periodReport(
      [inc(pesos(10000)), g('comida', pesos(1980)), g('super', pesos(1000))],
      [inc(pesos(10000)), g('comida', pesos(1500)), g('super', pesos(2000))],
      categories,
    );
    expect(r.income).toBe(pesos(10000));
    expect(r.expenses).toBe(pesos(2980));
    expect(r.leftover).toBe(pesos(7020));
    expect(r.byCategory[0]).toEqual({
      categoryId: 'comida',
      name: 'Comida fuera',
      amount: pesos(1980),
      previous: pesos(1500),
      changePct: 32,
    });
    expect(r.byCategory[1]?.changePct).toBe(-50);
    expect(r.expensesChangePct).toBe(-15);
  });

  it('sin periodo anterior no hay %', () => {
    const r = periodReport([g('comida', 100)], null, categories);
    expect(r.byCategory[0]?.changePct).toBeNull();
    expect(r.expensesChangePct).toBeNull();
  });

  it('pendientes y descartados no cuentan como gasto', () => {
    const r = periodReport(
      [g('comida', 100, { status: 'pendiente' }), g('comida', 50, { status: 'descartado' })],
      null,
      categories,
    );
    expect(r.expenses).toBe(0);
  });
});

describe('Lo que vimos (insights por reglas)', () => {
  it('categoría que más subió (>20%) con recomendación concreta', () => {
    const ins = buildInsights({
      periodNoun: 'quincena',
      period,
      today: '2026-11-28',
      categories,
      current: [g('comida', pesos(1980)), g('super', pesos(1300))],
      previous: [g('comida', pesos(1500)), g('super', pesos(1000))],
      goals: [],
    });
    expect(ins[0]).toEqual({
      kind: 'subida',
      title: 'Comida fuera subió 32%',
      recommendation: 'Si pones un presupuesto de $1,500, ahorrarías ~$480 por quincena.',
    });
  });

  it('no cuenta pagos de plantillas fijas (ej. luz bimestral)', () => {
    const ins = buildInsights({
      periodNoun: 'quincena',
      period,
      today: '2026-11-28',
      categories,
      current: [g('comida', pesos(650), { templateId: 'luz' }), g('comida', pesos(100))],
      previous: [g('comida', pesos(100))],
      goals: [],
      fixedTemplateIds: ['luz'],
    });
    expect(ins.find((i) => i.kind === 'subida')).toBeUndefined();
  });

  it('no avisa si subió 20% o menos', () => {
    const ins = buildInsights({
      periodNoun: 'mes',
      period,
      today: '2026-11-28',
      categories,
      current: [g('comida', pesos(1200))],
      previous: [g('comida', pesos(1000))],
      goals: [],
    });
    expect(ins.find((i) => i.kind === 'subida')).toBeUndefined();
  });

  it('recargos, vencidos y metas; máximo 3', () => {
    const ins = buildInsights({
      periodNoun: 'quincena',
      period,
      today: '2026-11-28',
      categories,
      current: [
        g('comida', pesos(3000)),
        g('rec', pesos(150)),
        g('super', pesos(500), { status: 'pendiente', date: '2026-11-20' }),
        g('super', pesos(500), { status: 'pendiente', date: '2026-11-29' }),
      ],
      previous: [g('comida', pesos(1000))],
      goals: [
        { name: 'Viaje', balance: pesos(3000), target: pesos(15000), contributed: pesos(1000) },
      ],
    });
    expect(ins).toHaveLength(3);
    expect(ins.map((i) => i.kind)).toEqual(['subida', 'recargos', 'vencidos']);
    expect(ins[1]?.title).toBe('Pagaste $150 en recargos e intereses');
    expect(ins[2]?.title).toBe('1 pago se venció');
  });

  it('avance de metas', () => {
    const ins = buildInsights({
      periodNoun: 'quincena',
      period,
      today: '2026-11-28',
      categories,
      current: [],
      previous: null,
      goals: [
        { name: 'Viaje', balance: pesos(3000), target: pesos(15000), contributed: pesos(1000) },
      ],
    });
    expect(ins).toEqual([
      {
        kind: 'metas',
        title: 'Apartaste $1,000 para tus metas',
        recommendation: 'A este ritmo completas "Viaje" en 12 quincenas.',
      },
    ]);
  });
});

describe('calendario', () => {
  it('total por día y categorías ordenadas por monto', () => {
    const days = dailyTotals(
      [
        g('comida', 300, { date: '2026-11-16' }),
        g('super', 1000, { date: '2026-11-16' }),
        g('super', 50, { date: '2026-11-17', status: 'pendiente' }),
        g('comida', 99, { date: '2026-12-01' }),
      ],
      { start: '2026-11-16', end: '2026-11-18' },
    );
    expect(days).toEqual([
      { date: '2026-11-16', total: 1300, categoryIds: ['super', 'comida'] },
      { date: '2026-11-17', total: 0, categoryIds: [] },
      { date: '2026-11-18', total: 0, categoryIds: [] },
    ]);
  });
});
