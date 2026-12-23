import { pesos } from '../../money';
import {
  activeMsi,
  buildStatements,
  cardDuesForPeriod,
  cardOwed,
  dueDateFor,
  installmentAmounts,
  installmentSchedule,
  paymentOutcome,
  statementCutFor,
  type CardPayment,
  type CardPurchase,
  type CreditCard,
} from '../cards';

const card: CreditCard = { id: 'c1', name: 'Oro', cutDay: 10, dueDay: 30, creditLimit: null };

const compra1000: CardPurchase = {
  id: 'p1',
  cardId: 'c1',
  amount: pesos(1000),
  date: '2026-12-05',
};
const compra500: CardPurchase = { id: 'p2', cardId: 'c1', amount: pesos(500), date: '2026-12-12' };
const tv: CardPurchase = {
  id: 'tv',
  cardId: 'c1',
  amount: pesos(9000),
  date: '2026-12-05',
  msiMonths: 12,
};

const find = (list: ReturnType<typeof buildStatements>, cut: string) => {
  const s = list.find((x) => x.cutDate === cut);
  if (!s) throw new Error(`No hay estado ${cut}`);
  return s;
};

describe('ciclo de la tarjeta', () => {
  it('día ≤ corte → estado que corta ese mes', () => {
    expect(statementCutFor(10, '2026-12-05')).toBe('2026-12-10');
    expect(statementCutFor(10, '2026-12-10')).toBe('2026-12-10');
  });

  it('día > corte → estado del mes siguiente', () => {
    expect(statementCutFor(10, '2026-12-12')).toBe('2027-01-10');
    expect(statementCutFor(10, '2026-12-31')).toBe('2027-01-10');
  });

  it('corte día 31 en un mes de 30 o en febrero usa el último día', () => {
    expect(statementCutFor(31, '2027-04-30')).toBe('2027-04-30');
    expect(statementCutFor(31, '2027-02-28')).toBe('2027-02-28');
    expect(statementCutFor(30, '2028-02-29')).toBe('2028-02-29');
    expect(statementCutFor(31, '2027-01-31')).toBe('2027-01-31');
  });

  it('fecha límite: mismo mes si el día es mayor al corte, si no el siguiente', () => {
    expect(dueDateFor('2026-12-10', 30)).toBe('2026-12-30');
    expect(dueDateFor('2027-02-10', 30)).toBe('2027-02-28');
    expect(dueDateFor('2026-12-25', 5)).toBe('2027-01-05');
  });

  it('la fecha límite siempre es después del corte', () => {
    // Corte 28 en febrero, límite 30 → no puede ser el mismo 28: pasa a marzo
    expect(dueDateFor('2027-02-28', 28)).toBe('2027-03-28');
    expect(dueDateFor('2027-02-28', 30)).toBe('2027-03-30');
  });
});

describe('casos obligatorios (corte 10, límite 30)', () => {
  it('compra de $1,000 el 5 dic → corta 10 dic, se paga 30 dic', () => {
    const [s] = buildStatements(card, [compra1000], [], '2026-12-05');
    expect(s?.cutDate).toBe('2026-12-10');
    expect(s?.dueDate).toBe('2026-12-30');
    expect(s?.total).toBe(pesos(1000));
  });

  it('compra de $500 el 12 dic → estado del 10 ene, se paga 30 ene', () => {
    const list = buildStatements(card, [compra500], [], '2026-12-12');
    const s = find(list, '2027-01-10');
    expect(s.dueDate).toBe('2027-01-30');
    expect(s.total).toBe(pesos(500));
  });

  it('TV de $9,000 a 12 MSI el 5 dic → $750 del 10 dic al 10 nov', () => {
    const sched = installmentSchedule(tv, 10);
    expect(sched).toHaveLength(12);
    expect(sched.every((i) => i.amount === pesos(750))).toBe(true);
    expect(sched[0]?.cutDate).toBe('2026-12-10');
    expect(sched[11]?.cutDate).toBe('2027-11-10');
    const list = buildStatements(card, [tv], [], '2026-12-05');
    expect(list.map((s) => s.cutDate)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
      '2027-04-10',
      '2027-05-10',
      '2027-06-10',
      '2027-07-10',
      '2027-08-10',
      '2027-09-10',
      '2027-10-10',
      '2027-11-10',
    ]);
    expect(list.every((s) => s.total === pesos(750))).toBe(true);
  });

  it('las dos compras + la TV: 10 dic = $1,750; 10 ene = $1,250', () => {
    const list = buildStatements(card, [compra1000, compra500, tv], [], '2026-12-15');
    expect(find(list, '2026-12-10').total).toBe(pesos(1750));
    const jan = find(list, '2027-01-10');
    expect(jan.purchases).toBe(pesos(500));
    expect(jan.installments).toBe(pesos(750));
    expect(jan.total).toBe(pesos(1250));
  });

  it('pago de $1,000 sobre $1,750 → $750 pasan al siguiente estado con aviso', () => {
    const outcome = paymentOutcome(pesos(1750), pesos(1000));
    expect(outcome.carry).toBe(pesos(750));
    expect(outcome.interestWarning).toBe(true);

    const payment: CardPayment = {
      id: 'pay',
      cardId: 'c1',
      amount: pesos(1000),
      statementCut: '2026-12-10',
      date: '2026-12-28',
    };
    const list = buildStatements(card, [compra1000, compra500, tv], [payment], '2026-12-28');
    const dec = find(list, '2026-12-10');
    expect(dec.paid).toBe(pesos(1000));
    expect(dec.settled).toBe(true);
    expect(dec.carry).toBe(pesos(750));
    const jan = find(list, '2027-01-10');
    expect(jan.previousBalance).toBe(pesos(750));
    expect(jan.total).toBe(pesos(500) + pesos(750) + pesos(750));
    expect(jan.carriedWithInterest).toBe(true);
  });
});

describe('mensualidades MSI', () => {
  it('los centavos que sobran van en la última', () => {
    expect(installmentAmounts(1000, 3)).toEqual([333, 333, 334]);
    expect(installmentAmounts(pesos(100), 3)).toEqual([3333, 3333, 3334]);
    expect(installmentAmounts(pesos(9000), 12).reduce((a, b) => a + b, 0)).toBe(pesos(9000));
  });

  it('1 mes o menos = un solo cargo', () => {
    expect(installmentAmounts(500, 1)).toEqual([500]);
    expect(installmentAmounts(500, 0)).toEqual([500]);
  });

  it('compra MSI después del corte: la primera cae en el estado siguiente', () => {
    const sched = installmentSchedule({ ...tv, date: '2026-12-20', msiMonths: 3 }, 10);
    expect(sched.map((i) => i.cutDate)).toEqual(['2027-01-10', '2027-02-10', '2027-03-10']);
    expect(sched.map((i) => i.number)).toEqual([1, 2, 3]);
  });

  it('corte 31: las mensualidades usan el último día de cada mes', () => {
    const sched = installmentSchedule(
      { id: 'x', cardId: 'c', amount: 300, date: '2027-01-15', msiMonths: 3 },
      31,
    );
    expect(sched.map((i) => i.cutDate)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
});

describe('estados de cuenta', () => {
  it('pago completo no deja saldo para el siguiente', () => {
    const pay: CardPayment = {
      id: 'x',
      cardId: 'c1',
      amount: pesos(1750),
      statementCut: '2026-12-10',
      date: '2026-12-29',
    };
    const list = buildStatements(card, [compra1000, compra500, tv], [pay], '2026-12-29');
    expect(find(list, '2026-12-10').carry).toBe(0);
    expect(find(list, '2027-01-10').previousBalance).toBe(0);
    expect(find(list, '2027-01-10').carriedWithInterest).toBe(false);
  });

  it('un estado sin pagar no se arrastra (sigue debiéndose como vencido)', () => {
    const list = buildStatements(card, [compra1000, compra500], [], '2027-01-05');
    expect(find(list, '2026-12-10').settled).toBe(false);
    expect(find(list, '2027-01-10').previousBalance).toBe(0);
  });

  it('pago de más deja saldo a favor en el siguiente estado', () => {
    const pay: CardPayment = {
      id: 'x',
      cardId: 'c1',
      amount: pesos(1200),
      statementCut: '2026-12-10',
      date: '2026-12-29',
    };
    const list = buildStatements(card, [compra1000, compra500], [pay], '2026-12-29');
    expect(find(list, '2027-01-10').previousBalance).toBe(-pesos(200));
    expect(find(list, '2027-01-10').total).toBe(pesos(300));
  });

  it('incluye el estado abierto aunque no tenga compras', () => {
    const list = buildStatements(card, [compra1000], [], '2027-02-15');
    expect(list.map((s) => s.cutDate)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
    ]);
  });

  it('sin movimientos: solo el estado abierto', () => {
    const list = buildStatements(card, [], [], '2026-12-15');
    expect(list).toHaveLength(1);
    expect(list[0]?.cutDate).toBe('2027-01-10');
    expect(list[0]?.total).toBe(0);
  });

  it('detalle: compras y mensualidades del estado', () => {
    const list = buildStatements(card, [compra1000, tv], [], '2026-12-06');
    const dec = find(list, '2026-12-10');
    expect(dec.items).toEqual([
      { purchaseId: 'p1', amount: pesos(1000), date: '2026-12-05', kind: 'compra' },
      {
        purchaseId: 'tv',
        amount: pesos(750),
        date: '2026-12-05',
        kind: 'msi',
        number: 1,
        of: 12,
      },
    ]);
  });
});

describe('pago de tarjeta en "por pagar"', () => {
  const statements = () => buildStatements(card, [compra1000, compra500, tv], [], '2026-12-20');

  it('aparece en el periodo donde cae la fecha límite, por el total', () => {
    const dues = cardDuesForPeriod([{ card, statements: statements() }], {
      start: '2026-12-16',
      end: '2026-12-31',
    });
    expect(dues).toEqual([
      {
        cardId: 'c1',
        cardName: 'Oro',
        cutDate: '2026-12-10',
        dueDate: '2026-12-30',
        amount: pesos(1750),
      },
    ]);
  });

  it('no aparece en un periodo anterior a la fecha límite', () => {
    const dues = cardDuesForPeriod([{ card, statements: statements() }], {
      start: '2026-12-01',
      end: '2026-12-15',
    });
    expect(dues).toEqual([]);
  });

  it('ya pagado (aunque sea parcial) deja de estar por pagar', () => {
    const pay: CardPayment = {
      id: 'x',
      cardId: 'c1',
      amount: pesos(1000),
      statementCut: '2026-12-10',
      date: '2026-12-28',
    };
    const list = buildStatements(card, [compra1000, compra500, tv], [pay], '2026-12-28');
    expect(
      cardDuesForPeriod([{ card, statements: list }], { start: '2026-12-16', end: '2026-12-31' }),
    ).toEqual([]);
    // En enero se debe el siguiente estado, con lo que quedó
    const jan = cardDuesForPeriod([{ card, statements: list }], {
      start: '2027-01-16',
      end: '2027-01-31',
    });
    expect(jan[0]?.amount).toBe(pesos(2000));
  });

  it('un estado vencido sin pagar sigue en "por pagar" del periodo siguiente', () => {
    const list = buildStatements(card, [compra1000], [], '2027-01-03');
    const dues = cardDuesForPeriod([{ card, statements: list }], {
      start: '2027-01-01',
      end: '2027-01-15',
    });
    expect(dues.map((d) => d.cutDate)).toEqual(['2026-12-10']);
  });

  it('estados en $0 o con saldo a favor no aparecen', () => {
    const list = buildStatements(card, [], [], '2026-12-20');
    expect(
      cardDuesForPeriod([{ card, statements: list }], { start: '2027-01-16', end: '2027-01-31' }),
    ).toEqual([]);
  });
});

describe('aviso de pago parcial', () => {
  it('pagar el total o más no avisa', () => {
    expect(paymentOutcome(pesos(1750), pesos(1750))).toEqual({ carry: 0, interestWarning: false });
    expect(paymentOutcome(pesos(1750), pesos(2000)).interestWarning).toBe(false);
  });
  it('pagar menos avisa y dice cuánto pasa', () => {
    expect(paymentOutcome(pesos(1750), pesos(200))).toEqual({
      carry: pesos(1550),
      interestWarning: true,
    });
  });
});

describe('MSI activos', () => {
  const card2: CreditCard = { id: 'c2', name: 'Azul', cutDay: 20, dueDay: 10, creditLimit: null };
  const cel: CardPurchase = {
    id: 'cel',
    cardId: 'c2',
    amount: pesos(6000),
    date: '2026-11-25',
    msiMonths: 6,
  };

  it('cuánto pagas al mes en total, por tarjeta y meses que faltan', () => {
    const r = activeMsi([card, card2], [tv, cel, compra1000], '2026-12-15');
    // TV: la del 10 dic ya cortó → faltan 11 (10 ene … 10 nov)
    // Celular: primera el 20 dic (compra 25 nov > corte 20 nov) → faltan 6
    expect(r.plans).toEqual([
      expect.objectContaining({
        purchaseId: 'tv',
        cardId: 'c1',
        monthly: pesos(750),
        remainingMonths: 11,
        totalMonths: 12,
        remainingAmount: pesos(8250),
      }),
      expect.objectContaining({
        purchaseId: 'cel',
        cardId: 'c2',
        monthly: pesos(1000),
        remainingMonths: 6,
        remainingAmount: pesos(6000),
      }),
    ]);
    expect(r.monthlyTotal).toBe(pesos(1750));
    expect(r.byCard).toEqual([
      { cardId: 'c1', monthly: pesos(750), plans: 1 },
      { cardId: 'c2', monthly: pesos(1000), plans: 1 },
    ]);
  });

  it('un plan terminado ya no aparece', () => {
    expect(activeMsi([card], [tv], '2027-11-11').plans).toEqual([]);
    expect(activeMsi([card], [tv], '2027-11-10').plans[0]?.remainingMonths).toBe(1);
  });
});

describe('cuánto debes en la tarjeta (para el disponible)', () => {
  it('suma estados sin pagar, el abierto y las mensualidades que faltan', () => {
    const list = buildStatements(card, [compra1000, compra500, tv], [], '2026-12-20');
    // dic 1,750 + ene 1,250 + feb…nov 10 × 750
    expect(cardOwed(list)).toBe(pesos(1750 + 1250 + 7500));
  });

  it('lo que ya pagaste no cuenta', () => {
    const pay: CardPayment = {
      id: 'x',
      cardId: 'c1',
      amount: pesos(1750),
      statementCut: '2026-12-10',
      date: '2026-12-28',
    };
    const list = buildStatements(card, [compra1000, compra500, tv], [pay], '2026-12-28');
    expect(cardOwed(list)).toBe(pesos(1250 + 7500));
  });
});
