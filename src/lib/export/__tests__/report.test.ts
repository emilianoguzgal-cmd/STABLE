import { pesos } from '../../money';
import type { FinanceTransaction } from '../../finance/types';
import { monthLabel, monthReportHtml, monthSummary, recentMonths } from '../report';

const tx = (
  p: Partial<FinanceTransaction> & Pick<FinanceTransaction, 'id' | 'type' | 'amount' | 'date'>,
) => ({ status: 'pagado', ...p }) as FinanceTransaction;

describe('resumen del mes', () => {
  const txs: FinanceTransaction[] = [
    tx({ id: '1', type: 'ingreso', amount: pesos(10000), date: '2026-12-01' }),
    tx({ id: '2', type: 'ingreso', amount: pesos(10000), date: '2026-12-16' }),
    tx({ id: '3', type: 'gasto', amount: pesos(3000), date: '2026-12-05', categoryId: 'super' }),
    tx({
      id: '4',
      type: 'gasto',
      amount: pesos(1000),
      date: '2026-12-06',
      categoryId: 'comida',
      cardKind: 'compra',
    }),
    tx({ id: '5', type: 'gasto', amount: pesos(1000), date: '2026-12-20', cardKind: 'pago' }),
    tx({
      id: '6',
      type: 'gasto',
      amount: pesos(500),
      date: '2026-12-21',
      status: 'pendiente',
      categoryId: 'super',
    }),
    tx({ id: '7', type: 'gasto', amount: pesos(9999), date: '2026-11-30', categoryId: 'super' }),
    tx({ id: '8', type: 'ajuste', amount: -pesos(200), date: '2026-12-10' }),
  ];

  it('ingresos, gastos (sin contar doble la tarjeta), metas y diferencia', () => {
    const s = monthSummary({
      transactions: txs,
      goalMovements: [
        { id: 'g1', goalId: 'a', amount: pesos(2000), createdAt: '2026-12-02T10:00:00Z' },
        { id: 'g2', goalId: 'a', amount: -pesos(500), createdAt: '2026-12-20T10:00:00Z' },
        { id: 'g3', goalId: 'a', amount: pesos(700), createdAt: '2026-11-02T10:00:00Z' },
      ],
      month: '2026-12',
      categoryName: (id) => ({ super: 'Súper', comida: 'Comida' })[id] ?? 'Otra',
    });
    expect(s.income).toBe(pesos(20000));
    expect(s.spent).toBe(pesos(4000));
    expect(s.saved).toBe(pesos(1500));
    expect(s.diff).toBe(pesos(16000));
    expect(s.pending).toBe(pesos(500));
    expect(s.byCategory).toEqual([
      { name: 'Súper', amount: pesos(3000), pct: 75 },
      { name: 'Comida', amount: pesos(1000), pct: 25 },
    ]);
    expect(s.count).toBe(7);
  });

  it('etiquetas de mes', () => {
    expect(monthLabel('2026-12')).toBe('diciembre 2026');
    expect(recentMonths('2027-02-10', 3)).toEqual(['2027-02', '2027-01', '2026-12']);
  });
});

describe('PDF (HTML)', () => {
  it('escapa el texto del usuario y muestra los montos', () => {
    const html = monthReportHtml({
      month: '2026-12',
      summary: {
        income: pesos(20000),
        spent: pesos(4000),
        saved: pesos(1500),
        diff: pesos(16000),
        pending: 0,
        count: 2,
        byCategory: [{ name: '<script>x</script>', amount: pesos(4000), pct: 100 }],
      },
      movements: [
        { date: '2026-12-05', concept: 'Tacos & "más"', category: 'Comida', amount: -pesos(150) },
      ],
      accent: '#38C8FD',
    });
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Resumen de diciembre 2026');
    expect(html).toContain('$20,000');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Tacos &amp; &quot;más&quot;');
    expect(html).toContain('−$150');
  });
});
