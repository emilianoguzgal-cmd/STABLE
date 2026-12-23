import { pesos } from '../../money';
import { canIAfford, goalsPlanRemaining } from '../affordability';
import { buildStatements, type CreditCard } from '../cards';
import { projectRunOut } from '../projection';
import type { FinanceTransaction, SummaryInput } from '../types';

const income: FinanceTransaction = {
  id: 'in',
  type: 'ingreso',
  amount: pesos(10000),
  status: 'pagado',
  date: '2026-12-16',
  incomeTag: 'fijo',
};

const input = (
  txs: FinanceTransaction[] = [],
  extra: Partial<SummaryInput> = {},
): SummaryInput => ({
  period: { start: '2026-12-16', end: '2026-12-31' },
  today: '2026-12-20',
  incomeType: 'fijo',
  incomeEstimate: 0,
  carryover: 0,
  transactions: [income, ...txs],
  variableTemplates: [],
  goalMovements: [],
  ...extra,
});

const card: CreditCard = { id: 'c1', name: 'Oro', cutDay: 10, dueDay: 30, creditLimit: null };
const tv = { id: 'tv', cardId: 'c1', amount: pesos(9000), date: '2026-12-05', msiMonths: 12 };

describe('¿Me alcanza?', () => {
  it('en efectivo: resta del Saldo libre', () => {
    const r = canIAfford({ input: input(), amount: pesos(3000), mode: 'efectivo' });
    expect(r.saldoBefore).toBe(pesos(10000));
    expect(r.saldoAfter).toBe(pesos(7000));
    expect(r.fits).toBe(true);
    expect(r.shortfall).toBe(0);
  });

  it('si no alcanza dice cuánto falta', () => {
    const r = canIAfford({ input: input(), amount: pesos(12000), mode: 'efectivo' });
    expect(r.fits).toBe(false);
    expect(r.shortfall).toBe(pesos(2000));
  });

  it('metas: avisa si deja menos de lo que toca apartar este periodo', () => {
    const r = canIAfford({
      input: input(),
      amount: pesos(9500),
      mode: 'efectivo',
      goals: { planRemaining: pesos(1000), saved: pesos(5000) },
    });
    expect(r.goals).toEqual({ kind: 'plan', amount: pesos(500) });
  });

  it('metas: si no alcanza y hay ahorro, dice cuánto tomarías de tus metas', () => {
    const r = canIAfford({
      input: input(),
      amount: pesos(11000),
      mode: 'efectivo',
      goals: { planRemaining: 0, saved: pesos(5000) },
    });
    expect(r.goals).toEqual({ kind: 'ahorro', amount: pesos(1000) });
  });

  it('metas: no las toca si sobra para el plan', () => {
    const r = canIAfford({
      input: input(),
      amount: pesos(1000),
      mode: 'efectivo',
      goals: { planRemaining: pesos(1000), saved: pesos(5000) },
    });
    expect(r.goals).toEqual({ kind: 'no', amount: 0 });
  });

  it('con tarjeta: no toca el Saldo libre si se paga en otro periodo', () => {
    const statements = buildStatements(card, [], [], '2026-12-20');
    const r = canIAfford({
      input: input(),
      amount: pesos(4000),
      mode: 'tarjeta',
      card: { card, statements },
    });
    expect(r.saldoAfter).toBe(r.saldoBefore);
    expect(r.card).toEqual({
      cutDate: '2027-01-10',
      dueDate: '2027-01-30',
      statementAfter: pesos(4000),
      dueThisPeriod: false,
    });
  });

  it('con tarjeta: sí lo toca si el pago vence dentro de este periodo', () => {
    // Corte 18, límite 28: comprar el 17 dic entra al estado que se paga el 28 dic
    const c2: CreditCard = { ...card, cutDay: 18, dueDay: 28 };
    const r = canIAfford({
      input: input([], { today: '2026-12-17' }),
      amount: pesos(4000),
      mode: 'tarjeta',
      card: { card: c2, statements: buildStatements(c2, [], [], '2026-12-17') },
    });
    expect(r.card?.dueThisPeriod).toBe(true);
    expect(r.saldoAfter).toBe(r.saldoBefore - pesos(4000));
  });

  it('a MSI: cuánto sube tu pago de los próximos meses', () => {
    const statements = buildStatements(card, [tv], [], '2026-12-20');
    const r = canIAfford({
      input: input(),
      amount: pesos(6000),
      mode: 'msi',
      months: 6,
      card: { card, statements },
      msiMonthlyNow: pesos(750),
    });
    expect(r.msi).toEqual({
      monthly: pesos(1000),
      months: 6,
      before: pesos(750),
      after: pesos(1750),
      firstCut: '2027-01-10',
    });
    expect(r.saldoAfter).toBe(r.saldoBefore);
  });

  it('monto en cero o negativo no calcula', () => {
    expect(canIAfford({ input: input(), amount: 0, mode: 'efectivo' }).valid).toBe(false);
  });
});

describe('plan de metas que falta este periodo', () => {
  it('suma lo que falta apartar de cada meta con fecha', () => {
    expect(
      goalsPlanRemaining([
        { perPeriod: pesos(500), contributedThisPeriod: pesos(200) },
        { perPeriod: pesos(300), contributedThisPeriod: pesos(400) },
        { perPeriod: null, contributedThisPeriod: 0 },
      ]),
    ).toBe(pesos(300));
  });
});

describe('proyección: ¿a este ritmo te quedas sin dinero?', () => {
  const suelto = (id: string, amount: number, date: string): FinanceTransaction => ({
    id,
    type: 'gasto',
    amount: pesos(amount),
    status: 'pagado',
    date,
  });

  it('avisa el día en que el Saldo libre llegaría a cero', () => {
    // 5 días transcurridos (16–20), $5,000 en sueltos → $1,000/día; Saldo libre $5,000 → 5 días más
    const txs = [
      suelto('a', 1500, '2026-12-16'),
      suelto('b', 1000, '2026-12-17'),
      suelto('c', 1500, '2026-12-19'),
      suelto('d', 1000, '2026-12-20'),
    ];
    expect(projectRunOut(input(txs))).toEqual({ date: '2026-12-25', day: 25, perDay: pesos(1000) });
  });

  it('no avisa si alcanza hasta el fin del periodo', () => {
    const txs = [
      suelto('a', 100, '2026-12-16'),
      suelto('b', 100, '2026-12-18'),
      suelto('c', 100, '2026-12-20'),
    ];
    expect(projectRunOut(input(txs))).toBeNull();
  });

  it('sin suficientes datos no muestra nada', () => {
    // Menos de 3 gastos
    expect(projectRunOut(input([suelto('a', 9000, '2026-12-16')]))).toBeNull();
    // Menos de 3 días del periodo
    const early = [
      suelto('a', 3000, '2026-12-16'),
      suelto('b', 3000, '2026-12-16'),
      suelto('c', 3000, '2026-12-17'),
    ];
    expect(projectRunOut(input(early, { today: '2026-12-17' }))).toBeNull();
  });

  it('si el Saldo libre ya es cero o negativo no proyecta', () => {
    const txs = [
      suelto('a', 4000, '2026-12-16'),
      suelto('b', 4000, '2026-12-17'),
      suelto('c', 3000, '2026-12-18'),
    ];
    expect(projectRunOut(input(txs))).toBeNull();
  });

  it('gastos fijos, pagos de tarjeta y compras con tarjeta no cuentan como ritmo', () => {
    const txs: FinanceTransaction[] = [
      { ...suelto('a', 3000, '2026-12-16'), templateId: 'renta' },
      { ...suelto('b', 3000, '2026-12-17'), cardKind: 'pago' },
      { ...suelto('c', 3000, '2026-12-18'), cardKind: 'compra' },
      suelto('d', 10, '2026-12-19'),
    ];
    expect(projectRunOut(input(txs))).toBeNull();
  });

  it('lo que se pasa de un presupuesto sí cuenta como ritmo', () => {
    const txs: FinanceTransaction[] = [
      { ...suelto('a', 3000, '2026-12-16'), templateId: 'super' },
      { ...suelto('b', 2000, '2026-12-18'), templateId: 'super' },
      { ...suelto('c', 1000, '2026-12-20'), templateId: 'super' },
    ];
    // Presupuesto $2,000 → se pasó $4,000 en 5 días = $800/día; Saldo libre 10,000 − 6,000 = 4,000
    const r = projectRunOut(
      input(txs, {
        variableTemplates: [
          { id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000), isActive: true },
        ],
      }),
    );
    expect(r).toEqual({ date: '2026-12-25', day: 25, perDay: pesos(800) });
  });
});
