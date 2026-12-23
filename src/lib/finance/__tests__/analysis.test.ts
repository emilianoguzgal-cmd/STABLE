import { pesos } from '../../money';
import {
  billForecast,
  comparePeriodsToDate,
  lastMonths,
  monthlyTrend,
  topChanges,
} from '../analysis';
import type { FinanceTemplate, FinanceTransaction } from '../types';

const g = (
  id: string,
  amount: number,
  date: string,
  categoryId: string,
  extra: Partial<FinanceTransaction> = {},
): FinanceTransaction => ({
  id,
  type: 'gasto',
  amount: pesos(amount),
  status: 'pagado',
  date,
  categoryId,
  ...extra,
});

describe('últimos 6 meses', () => {
  it('meses del más viejo al actual, con su etiqueta', () => {
    expect(lastMonths('2026-12-20', 6)).toEqual([
      { key: '2026-07', label: 'jul' },
      { key: '2026-08', label: 'ago' },
      { key: '2026-09', label: 'sep' },
      { key: '2026-10', label: 'oct' },
      { key: '2026-11', label: 'nov' },
      { key: '2026-12', label: 'dic' },
    ]);
    expect(lastMonths('2027-02-01', 3).map((m) => m.key)).toEqual([
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });
});

describe('tendencia por categoría', () => {
  const txs = [
    g('1', 1000, '2026-07-10', 'super'),
    g('2', 1200, '2026-12-01', 'super'),
    g('3', 500, '2026-12-05', 'comida'),
    g('4', 300, '2026-12-06', 'comida', { status: 'pendiente' }),
    g('5', 9999, '2026-12-06', 'tarjetas', { cardKind: 'pago' }),
    g('6', 800, '2026-12-07', 'ropa', { cardKind: 'compra' }),
    g('7', 4000, '2026-05-30', 'super'), // fuera de los 6 meses
    { ...g('8', 100, '2026-12-01', 'super'), type: 'ingreso' as const },
  ];

  it('suma gasto pagado por mes y categoría (compras con tarjeta sí, pagos de tarjeta no)', () => {
    const t = monthlyTrend(txs, '2026-12-20', 6);
    expect(t.monthTotals).toEqual([pesos(1000), 0, 0, 0, 0, pesos(2500)]);
    expect(t.categories).toEqual([
      {
        categoryId: 'super',
        totals: [pesos(1000), 0, 0, 0, 0, pesos(1200)],
        total: pesos(2200),
      },
      { categoryId: 'ropa', totals: [0, 0, 0, 0, 0, pesos(800)], total: pesos(800) },
      { categoryId: 'comida', totals: [0, 0, 0, 0, 0, pesos(500)], total: pesos(500) },
    ]);
  });

  it('promedio mensual de los meses con gasto', () => {
    const t = monthlyTrend(txs, '2026-12-20', 6);
    expect(t.average).toBe(Math.round((pesos(1000) + pesos(2500)) / 2));
  });
});

describe('comparación contra el periodo anterior (mismos días)', () => {
  const current = { start: '2026-12-16', end: '2026-12-31' };
  const previous = { start: '2026-12-01', end: '2026-12-15' };

  it('compara solo los mismos días transcurridos', () => {
    const txs = [
      g('a', 1000, '2026-12-17', 'super'),
      g('b', 600, '2026-12-02', 'super'),
      g('c', 900, '2026-12-14', 'super'), // día 14 del anterior: fuera de los 5 días
      g('d', 300, '2026-12-03', 'comida'),
    ];
    const c = comparePeriodsToDate(txs, current, previous, '2026-12-20');
    expect(c.days).toBe(5);
    expect(c.current).toBe(pesos(1000));
    expect(c.previous).toBe(pesos(900));
    expect(c.changePct).toBe(11);
    expect(c.byCategory).toEqual([
      {
        categoryId: 'super',
        current: pesos(1000),
        previous: pesos(600),
        diff: pesos(400),
        pct: 67,
      },
      { categoryId: 'comida', current: 0, previous: pesos(300), diff: -pesos(300), pct: -100 },
    ]);
  });

  it('las 3 que más cambiaron (en pesos, subida o bajada)', () => {
    const txs = [
      g('1', 1000, '2026-12-17', 'a'),
      g('2', 100, '2026-12-02', 'a'),
      g('3', 50, '2026-12-17', 'b'),
      g('4', 2000, '2026-12-02', 'c'),
      g('5', 300, '2026-12-17', 'd'),
      g('6', 300, '2026-12-02', 'd'),
      g('7', 200, '2026-12-17', 'e'),
    ];
    const c = comparePeriodsToDate(txs, current, previous, '2026-12-20');
    expect(topChanges(c, 3).map((x) => x.categoryId)).toEqual(['c', 'a', 'e']);
  });

  it('sin periodo anterior el % es null', () => {
    const c = comparePeriodsToDate([g('1', 100, '2026-12-17', 'a')], current, null, '2026-12-20');
    expect(c.previous).toBe(0);
    expect(c.changePct).toBeNull();
  });
});

describe('predicción de recibos por temporada', () => {
  const luz: FinanceTemplate = {
    id: 'luz',
    kind: 'recibo',
    name: 'Luz CFE',
    amount: pesos(500),
    isActive: true,
    schedule: { frequency: 'bimestral', dueDay: 20, anchorDate: '2025-01-20' },
  };

  it('usa el mismo bimestre del año pasado (temporada)', () => {
    const txs: FinanceTransaction[] = [
      g('a', 1800, '2026-01-20', 'serv', { templateId: 'luz' }),
      g('b', 600, '2026-11-20', 'serv', { templateId: 'luz' }),
    ];
    const f = billForecast([luz], txs, '2026-12-21');
    expect(f).toEqual([
      {
        templateId: 'luz',
        name: 'Luz CFE',
        nextDate: '2027-01-20',
        amount: pesos(1800),
        basis: 'temporada',
        last: pesos(600),
      },
    ]);
  });

  it('sin historial del año pasado usa los últimos recibos', () => {
    const txs: FinanceTransaction[] = [
      g('a', 600, '2026-09-20', 'serv', { templateId: 'luz' }),
      g('b', 800, '2026-11-20', 'serv', { templateId: 'luz' }),
    ];
    const [f] = billForecast([luz], txs, '2026-12-21');
    expect(f?.amount).toBe(pesos(700));
    expect(f?.basis).toBe('recientes');
  });

  it('sin recibos pagados usa el monto capturado', () => {
    const [f] = billForecast([luz], [], '2026-12-21');
    expect(f?.amount).toBe(pesos(500));
    expect(f?.basis).toBe('capturado');
    expect(f?.last).toBeNull();
  });

  it('solo recibos variables activos', () => {
    expect(billForecast([{ ...luz, kind: 'fijo' }], [], '2026-12-21')).toEqual([]);
    expect(billForecast([{ ...luz, isActive: false }], [], '2026-12-21')).toEqual([]);
  });
});
