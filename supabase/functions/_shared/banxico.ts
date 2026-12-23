/**
 * Lectura de la API SIE de Banxico y del tipo de cambio. Sin dependencias: lo usan
 * la app (src/lib/finance/fx.ts) y la Edge Function banxico-fx (Deno).
 */
export type ForeignCurrency = 'USD' | 'EUR';
/** Pesos por unidad × 1,000,000 */
export type RateMicro = number;
type ISODate = string;

const MICRO = 1_000_000n;
/** Rango razonable de pesos por unidad (evita capturas con dedo gordo) */
const MAX_RATE = 500;

/** "17.2345" o "17,2345" → 17234500. Inválido → null. */
export function parseRate(input: string): RateMicro | null {
  const clean = input.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const [int = '0', frac = ''] = clean.split('.');
  // 7 decimales para redondear a 6 (mitad hacia arriba)
  const padded = (frac + '0000000').slice(0, 7);
  let micro = BigInt(int) * MICRO + BigInt(padded.slice(0, 6));
  if (Number(padded[6]) >= 5) micro += 1n;
  if (micro <= 0n || micro > BigInt(MAX_RATE) * MICRO) return null;
  return Number(micro);
}

/** Series SIE de Banxico: FIX dólar y tipo de cambio del euro (pesos por unidad). */
export const BANXICO_SERIES: Record<string, ForeignCurrency> = {
  SF43718: 'USD',
  SF46410: 'EUR',
};

export function parseBanxicoDate(fecha: string): ISODate | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fecha);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export interface FxRate {
  currency: ForeignCurrency;
  date: ISODate;
  rateMicro: RateMicro;
}

/** Lee la respuesta de /series/SF43718,SF46410/datos/oportuno: el dato más reciente válido de cada serie. */
export function parseBanxicoSeries(body: unknown): FxRate[] {
  const series = (body as { bmx?: { series?: unknown } } | null)?.bmx?.series;
  if (!Array.isArray(series)) return [];
  const out: FxRate[] = [];
  for (const s of series as { idSerie?: string; datos?: { fecha?: string; dato?: string }[] }[]) {
    const currency = s.idSerie ? BANXICO_SERIES[s.idSerie] : undefined;
    if (!currency || !Array.isArray(s.datos)) continue;
    let best: FxRate | null = null;
    for (const d of s.datos) {
      const date = d.fecha ? parseBanxicoDate(d.fecha) : null;
      const rateMicro = d.dato ? parseRate(d.dato) : null;
      if (date && rateMicro && (!best || date > best.date)) best = { currency, date, rateMicro };
    }
    if (best) out.push(best);
  }
  return out;
}
