import { pesos } from '../../money';
import { adjustmentAmount, totalOf } from '../helpers';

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
