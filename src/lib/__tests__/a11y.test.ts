import { describeBars } from '../a11y';
import { spokenMoney } from '../money';

describe('descripción de gráficas', () => {
  it('lee cada mes, el más alto y el promedio', () => {
    expect(
      describeBars({
        title: 'Gasto por mes',
        labels: ['oct', 'nov', 'dic'],
        values: [300000, 342300, 100000],
        speak: (v) => spokenMoney(v),
        average: 247400,
      }),
    ).toBe(
      'Gasto por mes. oct: 3 mil pesos; nov: 3 mil 423 pesos; dic: 1 mil pesos. Más alto: nov. Promedio: 2 mil 474 pesos.',
    );
  });
  it('sin datos', () => {
    expect(describeBars({ title: 'X', labels: [], values: [], speak: String })).toBe(
      'X. Sin datos.',
    );
  });
});
