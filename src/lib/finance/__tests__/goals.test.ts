import { pesos } from '../../money';
import {
  canWithdraw,
  goalBalance,
  goalProgress,
  milestonesCrossed,
  perPeriodContribution,
  suggestWithdrawal,
} from '../goals';
import type { PeriodConfig } from '../types';

const q: PeriodConfig = { type: 'quincenal', startDay1: 1, startDay2: 16 };

describe('metas', () => {
  const movs = [
    { id: '1', goalId: 'a', amount: pesos(2000) },
    { id: '2', goalId: 'a', amount: pesos(1500) },
    { id: '3', goalId: 'a', amount: -pesos(500) },
    { id: '4', goalId: 'b', amount: pesos(999) },
  ];

  it('acumulado = apartados − retiros', () => {
    expect(goalBalance(movs, 'a')).toBe(pesos(3000));
  });

  it('progreso en %, tope 100', () => {
    expect(goalProgress(pesos(3000), pesos(15000))).toBe(20);
    expect(goalProgress(pesos(20000), pesos(15000))).toBe(100);
  });

  it('no se puede retirar más de lo acumulado', () => {
    expect(canWithdraw(pesos(3000), pesos(3000))).toBe(true);
    expect(canWithdraw(pesos(3000), pesos(3001))).toBe(false);
    expect(canWithdraw(pesos(3000), 0)).toBe(false);
  });

  it('cuánto apartar por periodo (redondeo hacia arriba)', () => {
    // faltan 11,500 en 6 quincenas → 1,916.67 → 191,667 centavos
    expect(perPeriodContribution(q, pesos(3500), pesos(15000), '2027-02-10', '2026-11-28')).toBe(
      191667,
    );
  });

  it('si la fecha ya pasó, todo lo que falta; si ya se cumplió, 0', () => {
    expect(perPeriodContribution(q, pesos(3500), pesos(15000), '2026-10-01', '2026-11-28')).toBe(
      pesos(11500),
    );
    expect(perPeriodContribution(q, pesos(15000), pesos(15000), '2027-02-10', '2026-11-28')).toBe(
      0,
    );
  });

  it('sugiere retirar si el saldo libre es negativo y hay metas con dinero', () => {
    const s = suggestWithdrawal(-pesos(800), [
      { goalId: 'a', name: 'Viaje', balance: pesos(500) },
      { goalId: 'b', name: 'Fondo', balance: pesos(3000) },
    ]);
    expect(s).toEqual({ goalId: 'b', name: 'Fondo', amount: pesos(800) });
  });

  it('la sugerencia no pasa de lo acumulado', () => {
    const s = suggestWithdrawal(-pesos(800), [{ goalId: 'a', name: 'Viaje', balance: pesos(500) }]);
    expect(s?.amount).toBe(pesos(500));
  });

  it('sin sugerencia si el saldo libre es positivo o las metas están vacías', () => {
    expect(suggestWithdrawal(pesos(10), [{ goalId: 'a', name: 'x', balance: 1 }])).toBeNull();
    expect(suggestWithdrawal(-pesos(10), [{ goalId: 'a', name: 'x', balance: 0 }])).toBeNull();
  });

  it('hitos de 25/50/75/100 que se cruzan', () => {
    expect(milestonesCrossed(pesos(2000), pesos(5500), pesos(10000))).toEqual([25, 50]);
    expect(milestonesCrossed(pesos(5000), pesos(5100), pesos(10000))).toEqual([]);
    expect(milestonesCrossed(pesos(9000), pesos(12000), pesos(10000))).toEqual([100]);
    expect(milestonesCrossed(pesos(6000), pesos(4000), pesos(10000))).toEqual([]);
  });
});
