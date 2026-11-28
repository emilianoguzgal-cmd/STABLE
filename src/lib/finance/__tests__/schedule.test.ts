import {
  dueDatesInRange,
  firstAnchor,
  nextDueDate,
  nextDueOptions,
  occurrencesPerYear,
  projectDues,
} from '../schedule';
import type { Schedule } from '../types';

const s = (partial: Partial<Schedule> & Pick<Schedule, 'frequency'>): Schedule => ({
  dueDay: 1,
  anchorDate: '2026-01-01',
  ...partial,
});

describe('vencimientos por frecuencia', () => {
  it('mensual día 31 usa el último día de cada mes', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'mensual', dueDay: 31, anchorDate: '2026-01-31' }),
        '2026-01-01',
        '2026-06-30',
      ),
    ).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']);
  });

  it('febrero bisiesto', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'mensual', dueDay: 31, anchorDate: '2028-01-31' }),
        '2028-02-01',
        '2028-02-29',
      ),
    ).toEqual(['2028-02-29']);
    expect(
      dueDatesInRange(
        s({ frequency: 'mensual', dueDay: 29, anchorDate: '2027-01-29' }),
        '2027-02-01',
        '2027-02-28',
      ),
    ).toEqual(['2027-02-28']);
  });

  it('semanal cada 7 días desde el ancla', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'semanal', anchorDate: '2026-11-02' }),
        '2026-11-01',
        '2026-11-30',
      ),
    ).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  });

  it('quincenal: dos días al mes', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'quincenal', dueDay: 15, dueDay2: 30, anchorDate: '2026-02-01' }),
        '2026-02-01',
        '2026-03-31',
      ),
    ).toEqual(['2026-02-15', '2026-02-28', '2026-03-15', '2026-03-30']);
  });

  it('quincenal sin segundo día: 15 días después', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'quincenal', dueDay: 5, anchorDate: '2026-11-01' }),
        '2026-11-01',
        '2026-11-30',
      ),
    ).toEqual(['2026-11-05', '2026-11-20']);
    expect(
      dueDatesInRange(
        s({ frequency: 'quincenal', dueDay: 20, anchorDate: '2026-11-01' }),
        '2026-11-01',
        '2026-11-30',
      ),
    ).toEqual(['2026-11-05', '2026-11-20']);
  });

  it('bimestral (luz CFE)', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'bimestral', dueDay: 20, anchorDate: '2026-01-20' }),
        '2026-01-01',
        '2026-12-31',
      ),
    ).toEqual(['2026-01-20', '2026-03-20', '2026-05-20', '2026-07-20', '2026-09-20', '2026-11-20']);
  });

  it('trimestral, semestral y anual', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'trimestral', dueDay: 10, anchorDate: '2026-02-10' }),
        '2026-01-01',
        '2026-12-31',
      ),
    ).toEqual(['2026-02-10', '2026-05-10', '2026-08-10', '2026-11-10']);
    expect(
      dueDatesInRange(
        s({ frequency: 'semestral', dueDay: 5, anchorDate: '2026-03-05' }),
        '2026-01-01',
        '2026-12-31',
      ),
    ).toEqual(['2026-03-05', '2026-09-05']);
    expect(
      dueDatesInRange(
        s({ frequency: 'anual', dueDay: 15, anchorDate: '2026-12-15' }),
        '2026-01-01',
        '2028-06-30',
      ),
    ).toEqual(['2026-12-15', '2027-12-15']);
  });

  it('anual el 29 de febrero', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'anual', dueDay: 29, anchorDate: '2028-02-29' }),
        '2028-01-01',
        '2030-12-31',
      ),
    ).toEqual(['2028-02-29', '2029-02-28', '2030-02-28']);
  });

  it('cada N meses', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'cada_n_meses', everyNMonths: 4, dueDay: 15, anchorDate: '2026-01-15' }),
        '2026-01-01',
        '2026-12-31',
      ),
    ).toEqual(['2026-01-15', '2026-05-15', '2026-09-15']);
  });

  it('nada antes del ancla', () => {
    expect(
      dueDatesInRange(
        s({ frequency: 'mensual', dueDay: 20, anchorDate: '2026-11-20' }),
        '2026-11-01',
        '2026-11-19',
      ),
    ).toEqual([]);
    expect(
      dueDatesInRange(
        s({ frequency: 'mensual', dueDay: 20, anchorDate: '2027-01-20' }),
        '2026-11-01',
        '2026-12-31',
      ),
    ).toEqual([]);
  });

  it('próximo vencimiento desde una fecha', () => {
    const renta = s({ frequency: 'mensual', dueDay: 1, anchorDate: '2026-01-01' });
    expect(nextDueDate(renta, '2026-11-28')).toBe('2026-12-01');
    expect(nextDueDate(renta, '2026-12-01')).toBe('2026-12-01');
    const luz = s({ frequency: 'bimestral', dueDay: 20, anchorDate: '2026-01-20' });
    expect(nextDueDate(luz, '2026-11-28')).toBe('2027-01-20');
  });

  it('ancla: primera fecha con ese día desde hoy', () => {
    expect(firstAnchor('mensual', 5, '2026-11-28')).toBe('2026-12-05');
    expect(firstAnchor('mensual', 28, '2026-11-28')).toBe('2026-11-28');
    expect(firstAnchor('mensual', 31, '2026-11-28')).toBe('2026-11-30');
    expect(firstAnchor('semanal', 1, '2026-11-28')).toBe('2026-11-28');
  });

  it('veces al año', () => {
    expect(occurrencesPerYear(s({ frequency: 'semanal' }))).toBe(52);
    expect(occurrencesPerYear(s({ frequency: 'quincenal' }))).toBe(24);
    expect(occurrencesPerYear(s({ frequency: 'mensual' }))).toBe(12);
    expect(occurrencesPerYear(s({ frequency: 'bimestral' }))).toBe(6);
    expect(occurrencesPerYear(s({ frequency: 'cada_n_meses', everyNMonths: 5 }))).toBeCloseTo(2.4);
  });
});

describe('opciones de próximo cobro', () => {
  it('bimestral: los próximos 2 meses posibles desde hoy', () => {
    expect(nextDueOptions(20, 2, '2026-11-28')).toEqual(['2026-12-20', '2027-01-20']);
    expect(nextDueOptions(28, 2, '2026-11-28')).toEqual(['2026-11-28', '2026-12-28']);
  });
  it('día 31 se ajusta al último día', () => {
    expect(nextDueOptions(31, 3, '2026-11-28')).toEqual(['2026-11-30', '2026-12-31', '2027-01-31']);
  });
});

describe('proyección de vencimientos', () => {
  it('junta pendientes existentes y vencimientos futuros sin duplicar', () => {
    const res = projectDues({
      from: '2026-11-28',
      to: '2026-12-10',
      templates: [
        {
          id: 'renta',
          kind: 'fijo',
          amount: 700000,
          schedule: { frequency: 'mensual', dueDay: 1, anchorDate: '2026-01-01' },
        },
        {
          id: 'net',
          kind: 'fijo',
          amount: 50000,
          schedule: { frequency: 'mensual', dueDay: 29, anchorDate: '2026-01-29' },
        },
        { id: 'super', kind: 'variable', amount: 1 },
      ],
      transactions: [
        // Ya generado (periodo actual) y pendiente
        {
          id: 't1',
          type: 'gasto',
          status: 'pendiente',
          date: '2026-11-29',
          amount: 50000,
          templateId: 'net',
        },
        // Vencido: se avisa como de hoy
        {
          id: 't2',
          type: 'gasto',
          status: 'pendiente',
          date: '2026-11-20',
          amount: 100,
          templateId: null,
        },
        // Pagado: no se avisa
        {
          id: 't3',
          type: 'gasto',
          status: 'pagado',
          date: '2026-11-30',
          amount: 1,
          templateId: 'x',
        },
      ],
    });
    expect(res.map((r) => `${r.templateId ?? r.txId}@${r.date}`)).toEqual([
      't2@2026-11-28',
      'net@2026-11-29',
      'renta@2026-12-01',
    ]);
  });
});
