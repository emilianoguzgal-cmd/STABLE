import {
  addDays,
  clampedDate,
  dayOfWeek,
  daysInMonth,
  diffDays,
  isLeapYear,
  parseISODate,
  todayIn,
  toISODate,
} from '../dates';

describe('fechas', () => {
  it('arma y separa fechas ISO', () => {
    expect(toISODate(2026, 1, 5)).toBe('2026-01-05');
    expect(parseISODate('2026-11-28')).toEqual({ year: 2026, month: 11, day: 28 });
  });

  it('suma días cruzando meses y años', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('cuenta días entre fechas', () => {
    expect(diffDays('2026-11-28', '2026-11-30')).toBe(2);
    expect(diffDays('2026-11-30', '2026-11-28')).toBe(-2);
    // cambio de horario no afecta (México ya no usa horario de verano, pero igual se prueba)
    expect(diffDays('2026-03-01', '2026-04-01')).toBe(31);
  });

  it('sabe de bisiestos y días por mes', () => {
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it('usa el último día si el día no existe en el mes', () => {
    expect(clampedDate(2026, 4, 31)).toBe('2026-04-30');
    expect(clampedDate(2026, 2, 30)).toBe('2026-02-28');
    expect(clampedDate(2028, 2, 31)).toBe('2028-02-29');
    expect(clampedDate(2026, 13, 1)).toBe('2027-01-01');
    expect(clampedDate(2026, 0, 15)).toBe('2025-12-15');
  });

  it('día de la semana (0 = domingo)', () => {
    expect(dayOfWeek('2026-11-29')).toBe(0);
    expect(dayOfWeek('2026-11-30')).toBe(1);
  });

  it('calcula hoy en America/Monterrey', () => {
    // 2026-11-29 03:00 UTC = 2026-11-28 21:00 en Monterrey (UTC−6)
    expect(todayIn('America/Monterrey', new Date('2026-11-29T03:00:00Z'))).toBe('2026-11-28');
    expect(todayIn('America/Monterrey', new Date('2026-11-29T07:00:00Z'))).toBe('2026-11-29');
  });
});
