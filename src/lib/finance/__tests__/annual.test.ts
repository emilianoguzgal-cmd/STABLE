import { pesos } from '../../money';
import {
  DEFAULT_SPLIT,
  annualPlan,
  nextAnnualDate,
  nextDateFor,
  splitExtra,
  type SplitPercents,
} from '../annual';
import { computePeriodSummary } from '../summary';
import type { PeriodConfig, SummaryInput } from '../types';

const quincenal: PeriodConfig = { type: 'quincenal', startDay1: 1, startDay2: 16 };

describe('gasto anual: cuánto apartar por periodo', () => {
  it('lo que falta / periodos que faltan hasta la fecha, hacia arriba', () => {
    // 20 dic → 15 mar: dic16, ene1, ene16, feb1, feb16, mar1 = 6 quincenas
    const p = annualPlan({
      config: quincenal,
      today: '2026-12-20',
      period: { start: '2026-12-16', end: '2026-12-31' },
      amount: pesos(6000),
      dueDate: '2027-03-15',
      savedBefore: 0,
      savedThisPeriod: 0,
    });
    expect(p.periodsLeft).toBe(6);
    expect(p.target).toBe(pesos(1000));
    expect(p.due).toBe(pesos(1000));
    expect(p.missing).toBe(pesos(6000));
    expect(p.payNow).toBe(false);
  });

  it('redondea hacia arriba al centavo', () => {
    const p = annualPlan({
      config: quincenal,
      today: '2026-12-20',
      period: { start: '2026-12-16', end: '2026-12-31' },
      amount: pesos(1000),
      dueDate: '2027-01-20',
      savedBefore: 0,
      savedThisPeriod: 0,
    });
    // dic16, ene1, ene16 = 3 → 333.333… → 333.34
    expect(p.periodsLeft).toBe(3);
    expect(p.target).toBe(33334);
  });

  it('lo apartado este periodo baja lo que falta apartar, sin cambiar la meta del periodo', () => {
    const p = annualPlan({
      config: quincenal,
      today: '2026-12-20',
      period: { start: '2026-12-16', end: '2026-12-31' },
      amount: pesos(6000),
      dueDate: '2027-03-15',
      savedBefore: 0,
      savedThisPeriod: pesos(600),
    });
    expect(p.target).toBe(pesos(1000));
    expect(p.due).toBe(pesos(400));
    expect(p.saved).toBe(pesos(600));
  });

  it('el siguiente periodo recalcula con lo ya apartado', () => {
    const p = annualPlan({
      config: quincenal,
      today: '2027-01-02',
      period: { start: '2027-01-01', end: '2027-01-15' },
      amount: pesos(6000),
      dueDate: '2027-03-15',
      savedBefore: pesos(1000),
      savedThisPeriod: 0,
    });
    expect(p.periodsLeft).toBe(5);
    expect(p.target).toBe(pesos(1000));
  });

  it('en el periodo de la fecha se aparta todo lo que falta y toca pagar', () => {
    const p = annualPlan({
      config: quincenal,
      today: '2027-03-02',
      period: { start: '2027-03-01', end: '2027-03-15' },
      amount: pesos(6000),
      dueDate: '2027-03-15',
      savedBefore: pesos(5500),
      savedThisPeriod: 0,
    });
    expect(p.periodsLeft).toBe(1);
    expect(p.due).toBe(pesos(500));
    expect(p.payNow).toBe(true);
  });

  it('fecha pasada: todo lo que falta, y toca pagar', () => {
    const p = annualPlan({
      config: quincenal,
      today: '2027-03-20',
      period: { start: '2027-03-16', end: '2027-03-31' },
      amount: pesos(6000),
      dueDate: '2027-03-15',
      savedBefore: pesos(2000),
      savedThisPeriod: 0,
    });
    expect(p.due).toBe(pesos(4000));
    expect(p.payNow).toBe(true);
  });

  it('ya completo: nada que apartar', () => {
    const p = annualPlan({
      config: quincenal,
      today: '2026-12-20',
      period: { start: '2026-12-16', end: '2026-12-31' },
      amount: pesos(6000),
      dueDate: '2027-03-15',
      savedBefore: pesos(6000),
      savedThisPeriod: 0,
    });
    expect(p.due).toBe(0);
    expect(p.missing).toBe(0);
  });

  it('siguiente fecha: un año después (29 feb → 28 feb)', () => {
    expect(nextAnnualDate('2027-03-15')).toBe('2028-03-15');
    expect(nextAnnualDate('2028-02-29')).toBe('2029-02-28');
  });
});

describe('apartados anuales en el Saldo libre', () => {
  const input: SummaryInput = {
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
    ],
    variableTemplates: [],
    goalMovements: [],
  };

  it('lo que falta apartar va en "por pagar"', () => {
    const s = computePeriodSummary({ ...input, annualDue: pesos(1000) });
    expect(s.committedAnnual).toBe(pesos(1000));
    expect(s.saldoLibre).toBe(pesos(9000));
  });

  it('lo ya apartado sale de "en tu cuenta" (como una meta)', () => {
    const s = computePeriodSummary({ ...input, annualNet: pesos(1000), annualDue: 0 });
    expect(s.tengo).toBe(pesos(9000));
    expect(s.saldoLibre).toBe(pesos(9000));
  });

  it('al pagar: el gasto sale y lo apartado regresa (neto: solo lo que faltó)', () => {
    const s = computePeriodSummary({
      ...input,
      transactions: [
        ...input.transactions,
        { id: 'pred', type: 'gasto', amount: pesos(6000), status: 'pagado', date: '2026-12-20' },
      ],
      annualNet: -pesos(5500),
    });
    expect(s.tengo).toBe(pesos(10000) - pesos(6000) + pesos(5500));
  });
});

describe('reparto de aguinaldo y PTU', () => {
  it('por defecto 40% deudas, 30% metas, 20% colchón, 10% gusto', () => {
    expect(DEFAULT_SPLIT).toEqual({ deudas: 40, metas: 30, colchon: 20, gusto: 10 });
    expect(splitExtra(pesos(10000), DEFAULT_SPLIT)).toEqual({
      deudas: pesos(4000),
      metas: pesos(3000),
      colchon: pesos(2000),
      gusto: pesos(1000),
    });
  });

  it('siempre suma exacto (los centavos que sobran van a gusto)', () => {
    const r = splitExtra(1001, DEFAULT_SPLIT);
    expect(r.deudas + r.metas + r.colchon + r.gusto).toBe(1001);
    expect(r).toEqual({ deudas: 400, metas: 300, colchon: 200, gusto: 101 });
  });

  it('acepta un reparto editado', () => {
    const custom: SplitPercents = { deudas: 0, metas: 50, colchon: 50, gusto: 0 };
    expect(splitExtra(pesos(999), custom)).toEqual({
      deudas: 0,
      metas: 49950,
      colchon: 49950,
      gusto: 0,
    });
  });

  it('si los porcentajes no suman 100 lo que sobra se queda libre (gusto)', () => {
    const r = splitExtra(pesos(1000), { deudas: 50, metas: 0, colchon: 0, gusto: 0 });
    expect(r).toEqual({ deudas: pesos(500), metas: 0, colchon: 0, gusto: pesos(500) });
  });
});

describe('fecha del gasto anual', () => {
  it('este año si aún no pasa, si no el siguiente', () => {
    expect(nextDateFor(3, 15, '2026-12-20')).toBe('2027-03-15');
    expect(nextDateFor(12, 20, '2026-12-20')).toBe('2026-12-20');
    expect(nextDateFor(12, 31, '2026-12-20')).toBe('2026-12-31');
    expect(nextDateFor(2, 30, '2027-01-10')).toBe('2027-02-28');
  });
});
