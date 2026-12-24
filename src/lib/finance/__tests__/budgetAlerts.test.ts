import { pesos } from '../../money';
import {
  alertKey,
  budgetAlertText,
  budgetLevel,
  budgetTone,
  crossedBy,
  pendingBudgetAlerts,
  percentUsed,
  pruneSent,
} from '../budgetAlerts';
import { planNotifications, type NotificationPlanInput } from '../notifications';

const v = (templateId: string, name: string, spent: number, budget = 1000) => ({
  templateId,
  name,
  budget: pesos(budget),
  spent: pesos(spent),
});

describe('alertas de presupuesto', () => {
  it('niveles: 80% y 100%', () => {
    expect(percentUsed(pesos(799.99), pesos(1000))).toBe(79);
    expect(budgetLevel(79)).toBe(0);
    expect(budgetLevel(80)).toBe(80);
    expect(budgetLevel(99)).toBe(80);
    expect(budgetLevel(100)).toBe(100);
    expect(budgetLevel(150)).toBe(100);
  });

  it('textos cortos', () => {
    expect(budgetAlertText('Súper', 80)).toBe('Súper: llevas 80%');
    expect(budgetAlertText('Súper', 100)).toBe('Súper: ya usaste todo');
  });

  it('color de la barra: ámbar al 80% y rojo suave al 100%', () => {
    expect(budgetTone(50)).toBe('normal');
    expect(budgetTone(85)).toBe('warning');
    expect(budgetTone(100)).toBe('danger');
  });

  it('solo las que tocan y no se han mandado en el periodo', () => {
    const vars = [v('super', 'Súper', 850), v('gas', 'Gasolina', 100), v('comida', 'Comida', 1200)];
    const p = '2026-12-16';
    const a = pendingBudgetAlerts(vars, p, []);
    expect(a.map((x) => x.text)).toEqual(['Comida: ya usaste todo', 'Súper: llevas 80%']);
    // Pasar de golpe al 100% también da por mandado el 80%
    expect(a[0]?.keys).toEqual([alertKey(p, 'comida', 80), alertKey(p, 'comida', 100)]);
    const sent = a.flatMap((x) => x.keys);
    expect(pendingBudgetAlerts(vars, p, sent)).toEqual([]);
    // Súper llega al 100% después: sale solo esa
    const later = pendingBudgetAlerts([v('super', 'Súper', 1000)], p, sent);
    expect(later.map((x) => x.text)).toEqual(['Súper: ya usaste todo']);
  });

  it('cada periodo empieza de cero', () => {
    const sent = [alertKey('2026-12-01', 'super', 80)];
    expect(pendingBudgetAlerts([v('super', 'Súper', 900)], '2026-12-16', sent)).toHaveLength(1);
    expect(pruneSent(sent, '2026-12-16')).toEqual([]);
  });

  it('sin presupuesto no hay alerta', () => {
    expect(pendingBudgetAlerts([v('x', 'X', 50, 0)], '2026-12-16', [])).toEqual([]);
  });

  it('avisar en la app solo cuando un gasto cruza el 80% o el 100%', () => {
    expect(crossedBy(v('s', 'Súper', 700), pesos(100))).toEqual({
      level: 80,
      text: 'Súper: llevas 80%',
    });
    expect(crossedBy(v('s', 'Súper', 850), pesos(50))).toBeNull();
    expect(crossedBy(v('s', 'Súper', 850), pesos(150))?.level).toBe(100);
    expect(crossedBy(v('s', 'Súper', 500), pesos(600))?.text).toBe('Súper: ya usaste todo');
  });
});

describe('alertas en el aviso del día (máximo 1 al día)', () => {
  const base = (over: Partial<NotificationPlanInput> = {}): NotificationPlanInput => ({
    from: '2026-11-23',
    nowMinutes: 15 * 60,
    days: 3,
    dues: [],
    periodEnd: '2026-11-30',
    pendingInPeriod: 0,
    nextPeriodStart: '2026-12-01',
    goalMilestones: [],
    weeklyReview: false,
    ...over,
  });
  const alerts = [{ text: 'Súper: llevas 80%', keys: ['k80'] }];

  it('sale en cuanto pasa si hoy no ha habido aviso', () => {
    const plan = planNotifications(base({ budgetAlerts: alerts }));
    expect(plan).toEqual([
      {
        date: '2026-11-23',
        hour: 15,
        minute: 1,
        title: 'Presupuesto',
        body: 'Súper: llevas 80%.',
        budgetKeys: ['k80'],
      },
    ]);
  });

  it('si hoy ya hubo aviso, mañana a las 9:00 y no sale nada más hoy', () => {
    const plan = planNotifications(
      base({ budgetAlerts: alerts, todayUsed: true, weeklyReview: true, from: '2026-11-22' }),
    );
    expect(plan[0]).toMatchObject({ date: '2026-11-23', hour: 9, budgetKeys: ['k80'] });
    expect(plan.some((p) => p.date === '2026-11-22')).toBe(false);
  });

  it('vencimientos primero, luego presupuestos (en la misma notificación)', () => {
    const plan = planNotifications(
      base({
        nowMinutes: 7 * 60,
        budgetAlerts: alerts,
        dues: [{ date: '2026-11-23', name: 'Renta', isSubscription: false }],
      }),
    );
    expect(plan[0]).toMatchObject({
      hour: 9,
      title: 'Pagos de hoy',
      body: 'Hoy vence Renta. Súper: llevas 80%.',
      budgetKeys: ['k80'],
    });
    expect(plan.filter((p) => p.date === '2026-11-23')).toHaveLength(1);
  });

  it('muy noche: se pasa a mañana a las 9:00', () => {
    const plan = planNotifications(base({ nowMinutes: 22 * 60 + 30, budgetAlerts: alerts }));
    expect(plan[0]).toMatchObject({ date: '2026-11-24', hour: 9 });
  });
});
