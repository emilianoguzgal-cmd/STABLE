import { pesos } from '../../money';
import { celebrationsForClose, needsNudge, weekRange, weeklyReview } from '../weekly';
import type { FinanceTransaction } from '../types';

const t = (p: Partial<FinanceTransaction>): FinanceTransaction => ({
  id: Math.random().toString(),
  type: 'gasto',
  amount: pesos(100),
  status: 'pagado',
  date: '2026-11-25',
  ...p,
});

describe('revisión semanal', () => {
  it('la semana va de lunes a domingo', () => {
    expect(weekRange('2026-11-29')).toEqual({ start: '2026-11-23', end: '2026-11-29' });
    expect(weekRange('2026-11-23')).toEqual({ start: '2026-11-23', end: '2026-11-29' });
  });

  it('gastado, pagos hechos, lo que viene y metas', () => {
    const r = weeklyReview({
      today: '2026-11-29',
      transactions: [
        t({ amount: pesos(500) }),
        t({ amount: pesos(7000), templateId: 'renta', date: '2026-11-24' }),
        t({ amount: pesos(99), date: '2026-11-20' }), // semana pasada
        t({ type: 'ingreso', amount: pesos(10000), incomeTag: 'fijo' }),
      ],
      upcoming: [
        { date: '2026-12-01', name: 'Renta', amount: pesos(7000) },
        { date: '2026-12-06', name: 'Netflix', amount: pesos(329) },
        { date: '2026-12-07', name: 'Lejos', amount: pesos(1) },
      ],
      goals: [{ name: 'Viaje', balance: pesos(3000), target: pesos(15000) }],
    });
    expect(r.spent).toBe(pesos(7500));
    expect(r.paymentsMade).toBe(1);
    expect(r.nextWeek.map((u) => u.name)).toEqual(['Renta', 'Netflix']);
    expect(r.nextWeekTotal).toBe(pesos(7329));
    expect(r.goals).toEqual([{ name: 'Viaje', percent: 20 }]);
  });
});

describe('celebrar y no cansar', () => {
  it('mensaje amable tras 5 días sin registrar', () => {
    expect(needsNudge('2026-11-23', '2026-11-28')).toBe(true);
    expect(needsNudge('2026-11-24', '2026-11-28')).toBe(false);
    expect(needsNudge(null, '2026-11-28')).toBe(false);
  });

  it('celebraciones al cerrar periodo', () => {
    expect(celebrationsForClose({ carryover: pesos(800), closedBefore: 0 })).toEqual([
      'primer_periodo',
      'saldo_a_favor',
    ]);
    expect(celebrationsForClose({ carryover: 0, closedBefore: 3 })).toEqual([]);
  });
});
