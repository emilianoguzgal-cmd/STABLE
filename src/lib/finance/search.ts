/**
 * Buscar y filtrar movimientos del Historial. Sin React: todo el cálculo vive aquí
 * (las pantallas no calculan dinero). Montos en centavos.
 */
import type { Cents } from '../money';
import { sumCents } from '../money';
import { daysInMonth, parseISODate, toISODate } from './dates';
import type { ISODate } from './types';

/** gasto = lo del día a día · pago = gastos fijos, recibos y pagos de tarjeta · ingreso */
export type MoveKind = 'gasto' | 'ingreso' | 'pago';
export type MoveCurrency = 'MXN' | 'USD' | 'EUR';

export type DateFilter =
  { preset: 'periodo' } | { preset: 'mes' } | { preset: 'rango'; from: ISODate; to: ISODate };

export interface SearchFilters {
  text: string;
  categoryIds: string[];
  kinds: MoveKind[];
  date: DateFilter | null;
  /** Monto mínimo y máximo en pesos (centavos), inclusive */
  min: Cents | null;
  max: Cents | null;
  cardId: string | null;
  currency: MoveCurrency | null;
}

export const EMPTY_FILTERS: SearchFilters = {
  text: '',
  categoryIds: [],
  kinds: [],
  date: null,
  min: null,
  max: null,
  cardId: null,
  currency: null,
};

/** Lo mínimo de un movimiento para buscarlo. */
export interface SearchableTx {
  id: string;
  date: ISODate;
  amount: Cents;
  type: 'gasto' | 'ingreso' | 'ajuste';
  status: string;
  note: string | null;
  categoryId: string | null;
  templateId: string | null;
  cardId: string | null;
  cardKind: string | null;
  currency: string | null;
  /** Nombre que se muestra (plantilla, nota o categoría) */
  label: string;
  categoryName: string | null;
}

export interface SearchContext {
  /** Quincena o mes actual del usuario */
  period: { start: ISODate; end: ISODate };
  today: ISODate;
  /** Tipo de cada plantilla (para saber qué es un pago fijo) */
  templateKinds: Readonly<Record<string, string>>;
}

export function moveKind(
  tx: Pick<SearchableTx, 'type' | 'templateId' | 'cardKind'>,
  templateKinds: Readonly<Record<string, string>>,
): MoveKind | null {
  if (tx.type === 'ingreso') return 'ingreso';
  if (tx.type === 'ajuste') return null;
  if (tx.cardKind === 'pago') return 'pago';
  const kind = tx.templateId ? templateKinds[tx.templateId] : undefined;
  if (kind && kind !== 'variable') return 'pago';
  return 'gasto';
}

/** Sin mayúsculas ni acentos: "super" encuentra "Súper". */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Monto con signo: entra (+) o sale (−). */
export function signedAmount(tx: Pick<SearchableTx, 'type' | 'amount'>): Cents {
  if (tx.type === 'ingreso' || tx.type === 'ajuste') return tx.amount;
  return -tx.amount;
}

function dateRange(date: DateFilter, ctx: SearchContext): { from: ISODate; to: ISODate } {
  if (date.preset === 'periodo') return { from: ctx.period.start, to: ctx.period.end };
  if (date.preset === 'mes') {
    const { year, month } = parseISODate(ctx.today);
    return {
      from: toISODate(year, month, 1),
      to: toISODate(year, month, daysInMonth(year, month)),
    };
  }
  return date.from <= date.to ? { from: date.from, to: date.to } : { from: date.to, to: date.from };
}

export function hasActiveSearch(f: SearchFilters): boolean {
  return (
    f.text.trim() !== '' ||
    f.categoryIds.length > 0 ||
    f.kinds.length > 0 ||
    f.date !== null ||
    f.min !== null ||
    f.max !== null ||
    f.cardId !== null ||
    f.currency !== null
  );
}

export interface SearchResult<T> {
  items: T[];
  count: number;
  /** Total neto en pesos: ingresos (+) menos gastos y pagos (−) */
  total: Cents;
}

/**
 * Busca en movimientos ya hechos (pagados). Lo pendiente vive en "Por pagar"
 * y lo descartado no cuenta. Más recientes primero.
 */
export function searchMoves<T extends SearchableTx>(
  txs: readonly T[],
  f: SearchFilters,
  ctx: SearchContext,
): SearchResult<T> {
  const words = normalize(f.text).split(/\s+/).filter(Boolean);
  const range = f.date ? dateRange(f.date, ctx) : null;
  const items = txs.filter((tx) => {
    if (tx.status !== 'pagado') return false;
    if (range && (tx.date < range.from || tx.date > range.to)) return false;
    if (f.categoryIds.length > 0 && !f.categoryIds.includes(tx.categoryId ?? '')) return false;
    if (f.kinds.length > 0) {
      const k = moveKind(tx, ctx.templateKinds);
      if (!k || !f.kinds.includes(k)) return false;
    }
    if (f.min !== null && tx.amount < f.min) return false;
    if (f.max !== null && tx.amount > f.max) return false;
    if (f.cardId !== null && tx.cardId !== f.cardId) return false;
    if (f.currency !== null && (tx.currency ?? 'MXN') !== f.currency) return false;
    if (words.length > 0) {
      const hay = normalize([tx.label, tx.note ?? '', tx.categoryName ?? ''].join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  items.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  return {
    items,
    count: items.length,
    total: sumCents(items.map(signedAmount)),
  };
}

export type FilterKey =
  'text' | `category:${string}` | `kind:${MoveKind}` | 'date' | 'min' | 'max' | 'card' | 'currency';

export interface FilterChip {
  key: FilterKey;
  label: string;
}

const KIND_LABEL: Record<MoveKind, string> = {
  gasto: 'Gastos',
  ingreso: 'Ingresos',
  pago: 'Pagos',
};

/** Chips de los filtros activos (se quitan con un toque). */
export function filterChips(
  f: SearchFilters,
  names: {
    category: (id: string) => string | undefined;
    card: (id: string) => string | undefined;
    money: (c: Cents) => string;
    date: (iso: ISODate) => string;
    periodNoun: string;
  },
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.text.trim()) chips.push({ key: 'text', label: `"${f.text.trim()}"` });
  for (const k of f.kinds) chips.push({ key: `kind:${k}`, label: KIND_LABEL[k] });
  if (f.date) {
    const label =
      f.date.preset === 'periodo'
        ? names.periodNoun === 'quincena'
          ? 'Esta quincena'
          : 'Este periodo'
        : f.date.preset === 'mes'
          ? 'Este mes'
          : `${names.date(f.date.from)} – ${names.date(f.date.to)}`;
    chips.push({ key: 'date', label });
  }
  for (const id of f.categoryIds) {
    chips.push({ key: `category:${id}`, label: names.category(id) ?? 'Categoría' });
  }
  if (f.min !== null) chips.push({ key: 'min', label: `Desde ${names.money(f.min)}` });
  if (f.max !== null) chips.push({ key: 'max', label: `Hasta ${names.money(f.max)}` });
  if (f.cardId !== null) chips.push({ key: 'card', label: names.card(f.cardId) ?? 'Tarjeta' });
  if (f.currency !== null) chips.push({ key: 'currency', label: f.currency });
  return chips;
}

export function removeFilter(f: SearchFilters, key: FilterKey): SearchFilters {
  if (key === 'text') return { ...f, text: '' };
  if (key === 'date') return { ...f, date: null };
  if (key === 'min') return { ...f, min: null };
  if (key === 'max') return { ...f, max: null };
  if (key === 'card') return { ...f, cardId: null };
  if (key === 'currency') return { ...f, currency: null };
  if (key.startsWith('kind:')) return { ...f, kinds: f.kinds.filter((k) => `kind:${k}` !== key) };
  return { ...f, categoryIds: f.categoryIds.filter((id) => `category:${id}` !== key) };
}

/** "24/12/2026" o "24/12/26" → "2026-12-24". null si no es una fecha válida. */
export function parseDayInput(text: string): ISODate | null {
  const m = text.trim().match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return toISODate(year, month, day);
}

/**
 * Propiedades del evento search_used: solo QUÉ filtros se usaron (sí/no y cuántos).
 * Nunca el texto buscado, montos, categorías ni tarjetas.
 */
export function searchEventProps(f: SearchFilters): Record<string, boolean | number> {
  const used = {
    text: f.text.trim() !== '',
    category: f.categoryIds.length > 0,
    kind: f.kinds.length > 0,
    date: f.date !== null,
    range: f.min !== null || f.max !== null,
    card: f.cardId !== null,
    currency: f.currency !== null,
  };
  return { ...used, filters: Object.values(used).filter(Boolean).length };
}
