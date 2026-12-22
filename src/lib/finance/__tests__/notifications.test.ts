import { planNotifications, type NotificationPlanInput } from '../notifications';

const base = (over: Partial<NotificationPlanInput> = {}): NotificationPlanInput => ({
  from: '2026-11-23', // lunes
  nowMinutes: 0,
  days: 7,
  dues: [],
  periodEnd: '2026-11-30',
  pendingInPeriod: 0,
  nextPeriodStart: '2026-12-01',
  goalMilestones: [],
  weeklyReview: false,
  ...over,
});

describe('notificaciones (máximo 1 al día)', () => {
  it('pagos que vencen hoy a las 9:00', () => {
    const plan = planNotifications(
      base({ dues: [{ date: '2026-11-24', name: 'Renta', isSubscription: false }] }),
    );
    expect(plan).toEqual([
      { date: '2026-11-24', hour: 9, minute: 0, title: 'Pagos de hoy', body: 'Hoy vence Renta.' },
    ]);
  });

  it('varios pagos el mismo día se juntan', () => {
    const plan = planNotifications(
      base({
        dues: [
          { date: '2026-11-24', name: 'Renta', isSubscription: false },
          { date: '2026-11-24', name: 'Luz', isSubscription: false },
          { date: '2026-11-24', name: 'Agua', isSubscription: false },
        ],
      }),
    );
    expect(plan[0]?.body).toBe('Hoy vence Renta, Luz y Agua.');
  });

  it('suscripción 3 días antes', () => {
    const plan = planNotifications(
      base({ dues: [{ date: '2026-11-27', name: 'Netflix', isSubscription: true }] }),
    );
    const sub = plan.find((p) => p.date === '2026-11-24');
    expect(sub?.title).toBe('Suscripción próxima');
    expect(sub?.body).toBe('Netflix se cobra en 3 días.');
  });

  it('3 días antes del cierre si hay pendientes', () => {
    const plan = planNotifications(base({ pendingInPeriod: 2 }));
    expect(plan).toEqual([
      {
        date: '2026-11-27',
        hour: 9,
        minute: 0,
        title: 'Fin de periodo',
        body: 'Faltan 3 días y tienes 2 pagos pendientes.',
      },
    ]);
  });

  it('inicio de periodo nuevo', () => {
    const plan = planNotifications(base({ from: '2026-11-28', days: 5 }));
    expect(plan.map((p) => p.date)).toEqual(['2026-12-01']);
    expect(plan[0]?.title).toBe('Nuevo periodo');
    const q = planNotifications(base({ from: '2026-11-28', days: 5, periodNoun: 'quincena' }));
    expect(q[0]?.title).toBe('Nueva quincena');
  });

  it('revisión semanal el domingo 7:00 pm', () => {
    const plan = planNotifications(base({ weeklyReview: true }));
    expect(plan).toEqual([
      {
        date: '2026-11-29',
        hour: 19,
        minute: 0,
        title: 'Revisión semanal',
        body: 'Tu revisión semanal está lista.',
      },
    ]);
  });

  it('si coinciden, una sola notificación con la de mayor prioridad primero', () => {
    const plan = planNotifications(
      base({
        weeklyReview: true,
        dues: [{ date: '2026-11-29', name: 'Renta', isSubscription: false }],
        goalMilestones: [{ date: '2026-11-29', goalName: 'Viaje', percent: 50 }],
      }),
    );
    const sunday = plan.filter((p) => p.date === '2026-11-29');
    expect(sunday).toHaveLength(1);
    expect(sunday[0]).toEqual({
      date: '2026-11-29',
      hour: 9,
      minute: 0,
      title: 'Pagos de hoy',
      body: 'Hoy vence Renta. Llegaste al 50% de Viaje. Tu revisión semanal está lista.',
    });
  });

  it('avance de metas a las 8:00 pm', () => {
    const plan = planNotifications(
      base({ goalMilestones: [{ date: '2026-11-23', goalName: 'Fondo', percent: 25 }] }),
    );
    expect(plan[0]).toMatchObject({ date: '2026-11-23', hour: 20, title: 'Avance de meta' });
  });

  it('hoy no programa lo que ya pasó', () => {
    const plan = planNotifications(
      base({
        nowMinutes: 10 * 60,
        dues: [{ date: '2026-11-23', name: 'Renta', isSubscription: false }],
        goalMilestones: [{ date: '2026-11-23', goalName: 'Fondo', percent: 25 }],
      }),
    );
    expect(plan.filter((p) => p.date === '2026-11-23')).toEqual([
      {
        date: '2026-11-23',
        hour: 20,
        minute: 0,
        title: 'Avance de meta',
        body: 'Llegaste al 25% de Fondo.',
      },
    ]);
  });

  it('nunca más de una por día', () => {
    const plan = planNotifications(
      base({
        days: 14,
        weeklyReview: true,
        pendingInPeriod: 3,
        dues: [
          { date: '2026-11-27', name: 'A', isSubscription: false },
          { date: '2026-11-30', name: 'Spotify', isSubscription: true },
        ],
      }),
    );
    const dates = plan.map((p) => p.date);
    expect(new Set(dates).size).toBe(dates.length);
  });
});
