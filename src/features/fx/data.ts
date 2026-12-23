import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import type { FxRate } from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';

/**
 * Último tipo de cambio guardado por la Edge Function de Banxico (uno por moneda).
 * Si la tabla aún no existe o no hay datos, regresa vacío y el usuario escribe el tipo de cambio.
 */
export function useLatestRates() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['fx', 'latest'],
    enabled: !!userId,
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<Partial<Record<FxRate['currency'], FxRate>>> => {
      const { data, error } = await supabase
        .from('exchange_rates')
        .select('currency, date, rate_micro')
        .order('date', { ascending: false })
        .limit(20);
      if (error || !data) return {};
      const out: Partial<Record<FxRate['currency'], FxRate>> = {};
      for (const r of data) {
        const c = r.currency as FxRate['currency'];
        if (!out[c]) out[c] = { currency: c, date: r.date, rateMicro: r.rate_micro };
      }
      return out;
    },
  });
}
