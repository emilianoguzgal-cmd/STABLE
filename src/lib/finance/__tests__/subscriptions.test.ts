import { pesos } from '../../money';
import { annualAmount, subscriptionsSummary } from '../subscriptions';
import type { FinanceTemplate, FinanceTransaction } from '../types';

const netflix: FinanceTemplate = {
  id: 'nf',
  kind: 'fijo',
  name: 'Netflix',
  amount: pesos(329),
  schedule: { frequency: 'mensual', dueDay: 18, anchorDate: '2026-01-18' },
};
const icloud: FinanceTemplate = {
  id: 'ic',
  kind: 'fijo',
  name: 'Antivirus',
  amount: pesos(600),
  schedule: { frequency: 'anual', dueDay: 3, anchorDate: '2027-03-03' },
};

const charge = (templateId: string, date: string, amount: number, status = 'pagado') =>
  ({
    id: `${templateId}${date}`,
    type: 'gasto',
    amount,
    status,
    date,
    templateId,
  }) as FinanceTransaction;

describe('suscripciones', () => {
  it('monto anual según frecuencia', () => {
    expect(annualAmount(netflix)).toBe(pesos(329 * 12));
    expect(annualAmount(icloud)).toBe(pesos(600));
    expect(
      annualAmount({
        ...netflix,
        amount: pesos(100),
        schedule: {
          frequency: 'cada_n_meses',
          everyNMonths: 5,
          dueDay: 1,
          anchorDate: '2026-01-01',
        },
      }),
    ).toBe(24000);
  });

  it('totales mensual y anual, próxima fecha y aviso de cambio de precio', () => {
    const r = subscriptionsSummary(
      [netflix, icloud],
      [
        charge('nf', '2026-09-18', pesos(299)),
        charge('nf', '2026-10-18', pesos(299)),
        charge('nf', '2026-11-18', pesos(329), 'pendiente'),
      ],
      '2026-11-28',
    );
    expect(r.totalAnnual).toBe(pesos(329 * 12 + 600));
    expect(r.totalMonthly).toBe(Math.round(pesos(329 * 12 + 600) / 12));
    const nf = r.items.find((i) => i.templateId === 'nf');
    expect(nf?.nextCharge).toBe('2026-12-18');
    expect(nf?.priceChange).toEqual({ previous: pesos(299), current: pesos(329) });
    const ic = r.items.find((i) => i.templateId === 'ic');
    expect(ic?.nextCharge).toBe('2027-03-03');
    expect(ic?.priceChange).toBeNull();
  });

  it('sin cambio si los dos últimos cobros son iguales', () => {
    const r = subscriptionsSummary(
      [netflix],
      [charge('nf', '2026-10-18', pesos(329)), charge('nf', '2026-11-18', pesos(329))],
      '2026-11-28',
    );
    expect(r.items[0]?.priceChange).toBeNull();
  });

  it('ignora cobros descartados al comparar', () => {
    const r = subscriptionsSummary(
      [netflix],
      [charge('nf', '2026-10-18', pesos(329)), charge('nf', '2026-11-18', pesos(1), 'descartado')],
      '2026-11-28',
    );
    expect(r.items[0]?.priceChange).toBeNull();
  });
});
