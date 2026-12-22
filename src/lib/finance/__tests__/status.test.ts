import { displayStatus, dueChip, isOverdue, paidLabel } from '../status';
import type { FinanceTransaction } from '../types';

const t = (p: Partial<FinanceTransaction>): FinanceTransaction => ({
  id: '1',
  type: 'gasto',
  amount: 100,
  status: 'pendiente',
  date: '2026-11-28',
  ...p,
});

describe('estados', () => {
  it('pendiente con fecha pasada = vencido', () => {
    expect(displayStatus(t({ date: '2026-11-27' }), '2026-11-28')).toBe('vencido');
    expect(isOverdue(t({ date: '2026-11-27' }), '2026-11-28')).toBe(true);
  });
  it('pendiente hoy no está vencido', () => {
    expect(displayStatus(t({ date: '2026-11-28' }), '2026-11-28')).toBe('pendiente');
  });
  it('pagado y descartado se quedan igual', () => {
    expect(displayStatus(t({ status: 'pagado', date: '2026-11-01' }), '2026-11-28')).toBe('pagado');
    expect(displayStatus(t({ status: 'descartado', date: '2026-11-01' }), '2026-11-28')).toBe(
      'descartado',
    );
  });
});

describe('chips de fecha', () => {
  it('Hoy / Mañana / En N días / Vencido', () => {
    expect(dueChip('2026-11-28', '2026-11-28')).toEqual({ label: 'Hoy', tone: 'warning' });
    expect(dueChip('2026-11-29', '2026-11-28')).toEqual({ label: 'Mañana', tone: 'warning' });
    expect(dueChip('2026-12-03', '2026-11-28')).toEqual({ label: 'En 5 días', tone: 'neutral' });
    expect(dueChip('2026-11-25', '2026-11-28')).toEqual({ label: 'Vencido', tone: 'danger' });
  });
});

describe('etiqueta de pagados (pagos atrasados de otro periodo)', () => {
  const period = { start: '2026-12-01', end: '2026-12-15' };
  it('un pago que venció en otro periodo y se pagó en este dice ambas fechas', () => {
    // Caso real: "Celular" venció el 18 nov, se pasó al siguiente periodo y se pagó el 11 dic
    expect(paidLabel({ date: '2026-11-18', paidOn: '2026-12-11' }, period)).toEqual({
      late: true,
      label: 'Vencía el 18 nov · pagado 11 dic',
    });
  });
  it('un pago del periodo muestra solo su fecha', () => {
    expect(paidLabel({ date: '2026-12-05', paidOn: '2026-12-04' }, period)).toEqual({
      late: false,
      label: '5 dic',
    });
  });
  it('vencido de otro periodo sin fecha de pago conocida igual se marca como atrasado', () => {
    expect(paidLabel({ date: '2026-11-18', paidOn: null }, period)).toEqual({
      late: true,
      label: 'Vencía el 18 nov',
    });
  });
});
