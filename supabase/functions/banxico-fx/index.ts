// Edge Function diaria: trae el tipo de cambio FIX (dólar) y el del euro de la API SIE de Banxico
// y lo guarda en public.exchange_rates. El token va en los secretos de Supabase (BANXICO_TOKEN).
// Se programa una vez al día desde el panel de Supabase (Integrations → Cron). Ver docs/MULTIMONEDA.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { parseBanxicoSeries } from '../_shared/banxico.ts';

const SIE_URL =
  'https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718,SF46410/datos/oportuno';

Deno.serve(async () => {
  const token = Deno.env.get('BANXICO_TOKEN');
  if (!token) {
    return Response.json({ ok: false, error: 'Falta el secreto BANXICO_TOKEN' }, { status: 500 });
  }
  const res = await fetch(SIE_URL, { headers: { 'Bmx-Token': token, Accept: 'application/json' } });
  if (!res.ok) {
    return Response.json({ ok: false, error: `Banxico respondió ${res.status}` }, { status: 502 });
  }
  const rates = parseBanxicoSeries(await res.json());
  if (rates.length === 0) {
    return Response.json({ ok: false, error: 'Banxico no trajo datos' }, { status: 502 });
  }
  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );
  const { error } = await admin.from('exchange_rates').upsert(
    rates.map((r) => ({
      currency: r.currency,
      date: r.date,
      rate_micro: r.rateMicro,
      source: 'banxico',
    })),
    { onConflict: 'currency,date' },
  );
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({
    ok: true,
    rates: rates.map((r) => ({ currency: r.currency, date: r.date })),
  });
});
