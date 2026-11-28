/**
 * Dinero en STABL: SIEMPRE centavos enteros (number entero en JS, bigint en la base).
 * Nunca se usan floats para montos. `Cents` es un alias documental.
 */
export type Cents = number;

export function assertCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new Error('El monto debe ser un entero de centavos');
  }
  return value;
}

/** Convierte pesos enteros a centavos (datos de ejemplo y pruebas). */
export function pesos(amount: number): Cents {
  return assertCents(Math.round(amount * 100));
}

/**
 * Lee lo que el usuario escribe ("1,234.5", "$ 80", "99.99") y regresa centavos.
 * Se hace por texto para no pasar nunca por un float. Regresa null si no es válido.
 */
export function parseMoneyInput(input: string): Cents | null {
  const clean = input.replace(/[$\s,]/g, '');
  if (clean === '') return null;
  const match = /^(-)?(\d+)(?:\.(\d{0,2}))?$/.exec(clean);
  if (!match) return null;
  const sign = match[1];
  const whole = match[2] ?? '0';
  const frac = match[3] ?? '';
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return sign ? -cents : cents;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export interface FormatOptions {
  /** Muestra "+" para positivos (útil en movimientos). */
  signed?: boolean;
  /** Fuerza mostrar centavos aunque sean .00 */
  forceCents?: boolean;
}

/** Formato MXN: $1,234 o $1,234.50 (centavos solo si no son cero). */
export function formatMoney(cents: Cents, opts: FormatOptions = {}): string {
  assertCents(cents);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  let body = `$${groupThousands(String(whole))}`;
  if (frac !== 0 || opts.forceCents) body += `.${String(frac).padStart(2, '0')}`;
  if (negative) return `−${body}`;
  if (opts.signed && cents > 0) return `+${body}`;
  return body;
}

/** Texto para inputs editables (sin símbolo ni comas): 123450 → "1234.50" */
export function centsToInput(cents: Cents): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const base = frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0')}`;
  return cents < 0 ? `-${base}` : base;
}

export function sumCents(values: readonly Cents[]): Cents {
  return values.reduce((acc, v) => acc + v, 0);
}

/** División entera hacia arriba (para "cuánto apartar por periodo"). */
export function divCeil(cents: Cents, parts: number): Cents {
  if (parts <= 0) return cents;
  return Math.ceil(cents / parts);
}

/** División entera hacia abajo (para "por día": nunca prometer de más). */
export function divFloor(cents: Cents, parts: number): Cents {
  if (parts <= 0) return 0;
  return Math.floor(cents / parts);
}

/** Formato corto para espacios chicos (calendario): $850, $1.2k, $15k */
export function formatCompact(cents: Cents): string {
  const whole = Math.floor(Math.abs(cents) / 100);
  const sign = cents < 0 ? '−' : '';
  if (whole >= 10000) return `${sign}$${Math.floor(whole / 1000)}k`;
  if (whole >= 1000) return `${sign}$${Math.floor(whole / 100) / 10}k`;
  return `${sign}$${whole}`;
}

/** Porcentaje entero (redondeado) de part respecto a total. */
export function percentOf(part: Cents, total: Cents): number {
  if (total === 0) return 0;
  return Math.round((part * 100) / total);
}
