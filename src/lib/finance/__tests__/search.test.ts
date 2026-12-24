import { pesos } from '../../money';
import {
  EMPTY_FILTERS,
  filterChips,
  hasActiveSearch,
  moveKind,
  normalize,
  parseDayInput,
  removeFilter,
  searchMoves,
  type SearchContext,
  type SearchFilters,
  type SearchableTx,
} from '../search';

const ctx: SearchContext = {
  period: { start: '2026-12-16', end: '2026-12-31' },
  today: '2026-12-24',
  templateKinds: { renta: 'fijo', luz: 'recibo', super: 'variable' },
};

let n = 0;
function tx(p: Partial<SearchableTx>): SearchableTx {
  n++;
  return {
    id: `t${n}`,
    date: '2026-12-20',
    amount: pesos(100),
    type: 'gasto',
    status: 'pagado',
    note: null,
    categoryId: 'comida',
    templateId: null,
    cardId: null,
    cardKind: null,
    currency: null,
    label: 'Gasto',
    categoryName: 'Comida fuera',
    ...p,
  };
}

const data: SearchableTx[] = [
  tx({
    id: 'tacos',
    label: 'Tacos',
    note: 'Tacos con amigos',
    amount: pesos(250),
    date: '2026-12-22',
  }),
  tx({
    id: 'super',
    label: 'Súper',
    categoryId: 'super',
    categoryName: 'Súper',
    templateId: 'super',
    amount: pesos(1200),
    date: '2026-12-18',
  }),
  tx({
    id: 'renta',
    label: 'Renta',
    categoryId: 'vivienda',
    categoryName: 'Vivienda',
    templateId: 'renta',
    amount: pesos(8000),
    date: '2026-12-16',
  }),
  tx({
    id: 'quincena',
    type: 'ingreso',
    label: 'Ingreso',
    categoryId: null,
    categoryName: null,
    amount: pesos(14000),
    date: '2026-12-16',
  }),
  tx({
    id: 'amazon',
    label: 'Amazon',
    amount: pesos(900),
    cardId: 'nu',
    cardKind: 'compra',
    currency: 'USD',
    date: '2026-12-10',
  }),
  tx({
    id: 'pagoTarjeta',
    label: 'Pago Nu',
    amount: pesos(3000),
    cardId: 'nu',
    cardKind: 'pago',
    categoryId: null,
    categoryName: null,
    date: '2026-12-05',
  }),
  tx({ id: 'pendiente', label: 'Luz', templateId: 'luz', status: 'pendiente', date: '2026-12-28' }),
  tx({ id: 'descartado', label: 'Gym', status: 'descartado' }),
];

const f = (p: Partial<SearchFilters>): SearchFilters => ({ ...EMPTY_FILTERS, ...p });
const ids = (p: Partial<SearchFilters>) => searchMoves(data, f(p), ctx).items.map((t) => t.id);

describe('buscar movimientos', () => {
  it('sin filtros: solo lo ya pagado, más reciente primero', () => {
    expect(ids({})).toEqual(['tacos', 'super', 'renta', 'quincena', 'amazon', 'pagoTarjeta']);
  });

  it('busca en nombre, nota y categoría, sin acentos ni mayúsculas', () => {
    expect(ids({ text: 'super' })).toEqual(['super']);
    expect(ids({ text: 'AMIGOS' })).toEqual(['tacos']);
    expect(ids({ text: 'vivienda' })).toEqual(['renta']);
    expect(ids({ text: 'comida tacos' })).toEqual(['tacos']);
    expect(ids({ text: 'nada parecido' })).toEqual([]);
  });

  it('tipo: gasto, ingreso o pago (fijos, recibos y pago de tarjeta)', () => {
    expect(ids({ kinds: ['ingreso'] })).toEqual(['quincena']);
    expect(ids({ kinds: ['pago'] })).toEqual(['renta', 'pagoTarjeta']);
    expect(ids({ kinds: ['gasto'] })).toEqual(['tacos', 'super', 'amazon']);
    expect(ids({ kinds: ['gasto', 'ingreso'] })).toHaveLength(4);
  });

  it('fecha: esta quincena, este mes o un rango', () => {
    expect(ids({ date: { preset: 'periodo' } })).toEqual(['tacos', 'super', 'renta', 'quincena']);
    expect(ids({ date: { preset: 'mes' } })).toHaveLength(6);
    expect(ids({ date: { preset: 'rango', from: '2026-12-05', to: '2026-12-10' } })).toEqual([
      'amazon',
      'pagoTarjeta',
    ]);
    // Rango al revés también funciona
    expect(ids({ date: { preset: 'rango', from: '2026-12-10', to: '2026-12-05' } })).toHaveLength(
      2,
    );
  });

  it('categoría, monto mínimo y máximo (inclusive)', () => {
    expect(ids({ categoryIds: ['super', 'vivienda'] })).toEqual(['super', 'renta']);
    expect(ids({ min: pesos(1200), max: pesos(3000) })).toEqual(['super', 'pagoTarjeta']);
  });

  it('tarjeta y moneda', () => {
    expect(ids({ cardId: 'nu' })).toEqual(['amazon', 'pagoTarjeta']);
    expect(ids({ currency: 'USD' })).toEqual(['amazon']);
    expect(ids({ currency: 'MXN' })).toHaveLength(5);
  });

  it('cuántos y total en pesos: ingresos (+) menos gastos y pagos (−)', () => {
    const r = searchMoves(data, f({ date: { preset: 'periodo' } }), ctx);
    expect(r.count).toBe(4);
    expect(r.total).toBe(pesos(14000 - 250 - 1200 - 8000));
    const gastos = searchMoves(data, f({ kinds: ['gasto'] }), ctx);
    expect(gastos.total).toBe(-pesos(250 + 1200 + 900));
  });

  it('un ajuste de saldo suma o resta con su signo', () => {
    const r = searchMoves(
      [tx({ type: 'ajuste', amount: -pesos(50), label: 'Saldo editado' })],
      f({}),
      ctx,
    );
    expect(r.total).toBe(-pesos(50));
    expect(moveKind({ type: 'ajuste', templateId: null, cardKind: null }, {})).toBeNull();
  });
});

describe('chips de filtros', () => {
  const names = {
    category: (id: string) => ({ super: 'Súper' })[id],
    card: (id: string) => ({ nu: 'Nu' })[id],
    money: (c: number) => `$${c / 100}`,
    date: (iso: string) => iso.slice(8),
    periodNoun: 'quincena',
  };
  const all = f({
    text: ' tacos ',
    kinds: ['gasto'],
    date: { preset: 'periodo' },
    categoryIds: ['super'],
    min: pesos(10),
    max: pesos(500),
    cardId: 'nu',
    currency: 'USD',
  });

  it('un chip por filtro activo', () => {
    expect(filterChips(all, names).map((c) => c.label)).toEqual([
      '"tacos"',
      'Gastos',
      'Esta quincena',
      'Súper',
      'Desde $10',
      'Hasta $500',
      'Nu',
      'USD',
    ]);
  });

  it('quitar un chip quita solo ese filtro', () => {
    let cur = all;
    for (const chip of filterChips(all, names)) cur = removeFilter(cur, chip.key);
    expect(cur).toEqual(EMPTY_FILTERS);
    expect(removeFilter(all, 'category:super').categoryIds).toEqual([]);
    expect(removeFilter(all, 'kind:gasto').kinds).toEqual([]);
    expect(removeFilter(all, 'min').max).toBe(pesos(500));
  });

  it('sabe si hay búsqueda activa', () => {
    expect(hasActiveSearch(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveSearch(f({ text: '  ' }))).toBe(false);
    expect(hasActiveSearch(f({ currency: 'EUR' }))).toBe(true);
  });
});

describe('fechas escritas a mano', () => {
  it('acepta dd/mm/aaaa y dd/mm/aa', () => {
    expect(parseDayInput('24/12/2026')).toBe('2026-12-24');
    expect(parseDayInput('1/2/26')).toBe('2026-02-01');
    expect(parseDayInput('29-02-2028')).toBe('2028-02-29');
  });
  it('rechaza fechas que no existen', () => {
    expect(parseDayInput('31/04/2026')).toBeNull();
    expect(parseDayInput('29/02/2026')).toBeNull();
    expect(parseDayInput('hoy')).toBeNull();
  });
  it('normaliza texto', () => {
    expect(normalize('  Súper Ñandú ')).toBe('super nandu');
  });
});

describe('evento search_used (sin texto ni montos)', () => {
  it('solo dice qué tipo de filtros se usaron', () => {
    const { searchEventProps } = jest.requireActual<typeof import('../search')>('../search');
    expect(searchEventProps(EMPTY_FILTERS_FOR_EVENT())).toEqual({
      text: false,
      category: false,
      kind: false,
      date: false,
      range: false,
      card: false,
      currency: false,
      filters: 0,
    });
    const p = searchEventProps({
      ...EMPTY_FILTERS_FOR_EVENT(),
      text: 'oxxo',
      min: pesos(100),
      categoryIds: ['a', 'b'],
    });
    expect(p).toMatchObject({ text: true, range: true, category: true, filters: 3 });
    expect(JSON.stringify(p)).not.toMatch(/oxxo|10000/);
  });
});

function EMPTY_FILTERS_FOR_EVENT() {
  return { ...jest.requireActual<typeof import('../search')>('../search').EMPTY_FILTERS };
}

it('las propiedades pasan el filtro de privacidad de la analítica', () => {
  const { sanitizeProps } = jest.requireActual<typeof import('../../analytics')>('../../analytics');
  const { searchEventProps } = jest.requireActual<typeof import('../search')>('../search');
  const p = searchEventProps(EMPTY_FILTERS_FOR_EVENT());
  expect(Object.keys(sanitizeProps(p))).toEqual(Object.keys(p));
});
