import { pesos } from '../../money';
import {
  autopayToMark,
  computeCarryover,
  generatePeriodItems,
  incomeDedupeKey,
  templateDedupeKey,
} from '../closing';
import type { FinanceTemplate, FinanceTransaction } from '../types';

const period = { start: '2026-11-16', end: '2026-11-30' };

const templates: FinanceTemplate[] = [
  {
    id: 'renta',
    kind: 'fijo',
    name: 'Renta',
    amount: pesos(7000),
    categoryId: 'viv',
    schedule: { frequency: 'mensual', dueDay: 20, anchorDate: '2026-01-20' },
  },
  {
    id: 'gym',
    kind: 'fijo',
    name: 'Gym',
    amount: pesos(150),
    categoryId: 'salud',
    schedule: { frequency: 'semanal', dueDay: 1, anchorDate: '2026-11-02' },
  },
  {
    id: 'luz',
    kind: 'fijo',
    name: 'Luz',
    amount: pesos(650),
    schedule: { frequency: 'bimestral', dueDay: 20, anchorDate: '2026-02-20' },
  },
  {
    id: 'viejo',
    kind: 'fijo',
    name: 'Inactiva',
    amount: pesos(100),
    isActive: false,
    schedule: { frequency: 'mensual', dueDay: 18, anchorDate: '2026-01-18' },
  },
  { id: 'super', kind: 'variable', name: 'Súper', amount: pesos(2000) },
];

describe('inicio de periodo', () => {
  it('crea el ingreso fijo y un pendiente por cada vencimiento dentro del periodo', () => {
    const items = generatePeriodItems({
      period,
      periodId: 'p1',
      templates,
      incomeType: 'fijo',
      incomeAmount: pesos(10000),
    });
    const income = items.filter((i) => i.type === 'ingreso');
    expect(income).toEqual([
      {
        type: 'ingreso',
        amount: pesos(10000),
        status: 'pagado',
        date: '2026-11-16',
        incomeTag: 'fijo',
        templateId: null,
        categoryId: null,
        dedupeKey: incomeDedupeKey('p1'),
      },
    ]);
    const gastos = items.filter((i) => i.type === 'gasto');
    // renta 20, gym 16/23/30; luz es de meses pares desde febrero → no cae en noviembre
    expect(gastos.map((g) => `${g.templateId}@${g.date}`)).toEqual([
      'gym@2026-11-16',
      'renta@2026-11-20',
      'gym@2026-11-23',
      'gym@2026-11-30',
    ]);
    expect(gastos.every((g) => g.status === 'pendiente')).toBe(true);
    expect(gastos[1]?.dedupeKey).toBe(templateDedupeKey('renta', '2026-11-20'));
  });

  it('es determinista: generar dos veces da las mismas llaves (idempotente con la base)', () => {
    const a = generatePeriodItems({
      period,
      periodId: 'p1',
      templates,
      incomeType: 'fijo',
      incomeAmount: 1,
    });
    const b = generatePeriodItems({
      period,
      periodId: 'p1',
      templates,
      incomeType: 'fijo',
      incomeAmount: 1,
    });
    expect(a.map((i) => i.dedupeKey)).toEqual(b.map((i) => i.dedupeKey));
    expect(new Set(a.map((i) => i.dedupeKey)).size).toBe(a.length);
  });

  it('ingreso variable no crea transacción (se usa el estimado)', () => {
    const items = generatePeriodItems({
      period,
      periodId: 'p1',
      templates: [],
      incomeType: 'variable',
      incomeAmount: pesos(8000),
    });
    expect(items).toEqual([]);
  });

  it('ingreso fijo en 0 no crea transacción', () => {
    expect(
      generatePeriodItems({
        period,
        periodId: 'p1',
        templates: [],
        incomeType: 'fijo',
        incomeAmount: 0,
      }),
    ).toEqual([]);
  });
});

describe('domiciliados', () => {
  it('se marcan pagados solo en su fecha (o después)', () => {
    const txs: FinanceTransaction[] = [
      {
        id: 'a',
        type: 'gasto',
        amount: 1,
        status: 'pendiente',
        date: '2026-11-28',
        templateId: 'net',
      },
      {
        id: 'b',
        type: 'gasto',
        amount: 1,
        status: 'pendiente',
        date: '2026-11-29',
        templateId: 'net',
      },
      {
        id: 'c',
        type: 'gasto',
        amount: 1,
        status: 'pendiente',
        date: '2026-11-20',
        templateId: 'renta',
      },
      {
        id: 'd',
        type: 'gasto',
        amount: 1,
        status: 'pagado',
        date: '2026-11-01',
        templateId: 'net',
      },
    ];
    const tpls: FinanceTemplate[] = [
      { id: 'net', kind: 'fijo', name: 'Internet', amount: 1, isAutopay: true },
      { id: 'renta', kind: 'fijo', name: 'Renta', amount: 1, isAutopay: false },
    ];
    expect(autopayToMark(txs, tpls, '2026-11-28')).toEqual(['a']);
  });
});

describe('sobrante', () => {
  it('solo si sobró dinero', () => {
    expect(computeCarryover([pesos(800)])).toBe(pesos(800));
    expect(computeCarryover([pesos(800), -pesos(300)])).toBe(pesos(500));
    expect(computeCarryover([-pesos(100)])).toBe(0);
    expect(computeCarryover([])).toBe(0);
  });
});
