import { pesos } from '../../money';
import { adjustmentAmount, topShortcuts, totalOf } from '../helpers';

describe('ajuste de saldo', () => {
  it('desde el saldo real', () => {
    expect(adjustmentAmount({ mode: 'real', real: pesos(3000), tengo: pesos(3500) })).toBe(
      -pesos(500),
    );
    expect(adjustmentAmount({ mode: 'real', real: pesos(4000), tengo: pesos(3500) })).toBe(
      pesos(500),
    );
    expect(adjustmentAmount({ mode: 'real', real: null, tengo: 1 })).toBeNull();
  });
  it('sumar o restar', () => {
    expect(adjustmentAmount({ mode: 'diferencia', diff: pesos(250), sign: 'mas' })).toBe(
      pesos(250),
    );
    expect(adjustmentAmount({ mode: 'diferencia', diff: pesos(250), sign: 'menos' })).toBe(
      -pesos(250),
    );
  });
  it('totales', () => {
    expect(totalOf([{ amount: 100 }, { amount: 250 }])).toBe(350);
    expect(totalOf([])).toBe(0);
  });
});

describe('atajos', () => {
  const g = (categoryId: string, amount: number, extra: object = {}) => ({
    type: 'gasto',
    status: 'pagado',
    amount,
    categoryId,
    ...extra,
  });
  it('los 4 gastos más repetidos (mínimo 2 veces)', () => {
    const res = topShortcuts([
      g('cafe', 5500),
      g('cafe', 5500),
      g('cafe', 5500),
      g('super', 50000),
      g('super', 50000),
      g('uber', 9000),
      g('uber', 9000),
      g('taxi', 1),
      g('renta', 700000, { generated: true }),
      g('renta', 700000, { generated: true }),
      g('x', 100, { status: 'pendiente' }),
      g('x', 100, { status: 'pendiente' }),
    ]);
    expect(res.map((s) => s.categoryId)).toEqual(['cafe', 'super', 'uber']);
    expect(res[0]).toEqual({ categoryId: 'cafe', templateId: null, amount: 5500, count: 3 });
  });
});
