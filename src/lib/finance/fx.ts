import type { Cents } from '../money';

/**
 * Multimoneda (Pro). La moneda base es MXN: `amount` siempre está en centavos de peso.
 * De un gasto en USD/EUR se guardan además el monto original (centavos de esa moneda),
 * la moneda y el tipo de cambio del día en millonésimas (entero). Nunca se recalcula el historial.
 */
import type { ForeignCurrency, RateMicro } from '../../../supabase/functions/_shared/banxico';

export {
  BANXICO_SERIES,
  parseBanxicoDate,
  parseBanxicoSeries,
  parseRate,
  type FxRate,
  type ForeignCurrency,
  type RateMicro,
} from '../../../supabase/functions/_shared/banxico';

export const CURRENCIES: readonly ForeignCurrency[] = ['USD', 'EUR'];
export type Currency = 'MXN' | ForeignCurrency;

const MICRO = 1_000_000n;

/** 17234500 → "17.2345" */
export function formatRate(rate: RateMicro): string {
  return (rate / 1_000_000).toFixed(4);
}

/** Para un campo editable: sin ceros de más ("20", "17.25"). */
export function rateInput(rate: RateMicro): string {
  const int = Math.floor(rate / 1_000_000);
  const frac = String(rate % 1_000_000)
    .padStart(6, '0')
    .replace(/0+$/, '');
  return frac ? `${int}.${frac}` : String(int);
}

/** Centavos de la moneda original × tipo de cambio → centavos de peso (al centavo, mitad lejos de cero). */
export function toMxn(original: Cents, rate: RateMicro): Cents {
  const neg = original < 0;
  const abs = BigInt(Math.abs(original)) * BigInt(rate);
  const rounded = (abs + MICRO / 2n) / MICRO;
  return Number(neg ? -rounded : rounded);
}

const SYMBOL: Record<ForeignCurrency, string> = { USD: 'US$', EUR: '€' };

export function formatForeign(cents: Cents, currency: ForeignCurrency): string {
  const abs = Math.abs(cents);
  const text = (abs / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${cents < 0 ? '−' : ''}${SYMBOL[currency]}${text}`;
}
