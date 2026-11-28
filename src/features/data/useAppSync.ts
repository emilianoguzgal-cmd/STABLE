import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { getPeriodForDate, todayIn } from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { needsClosing } from '../closing/service';
import { periodConfigOf } from './mappers';
import { useProfile } from './queries';
import { syncPeriods } from './sync';

/**
 * Al abrir la app (y al volver a ella): asegura el periodo actual, marca domiciliados
 * y, si hay periodos anteriores sin cerrar, abre el cierre. Seguro de correr muchas veces.
 */
export function useAppSync(onSynced?: () => void) {
  const profile = useProfile();
  const qc = useQueryClient();
  const router = useRouter();
  const running = useRef(false);
  const closingShownFor = useRef<string | null>(null);

  const run = useCallback(async () => {
    const p = profile.data;
    if (!p || running.current) return;
    running.current = true;
    try {
      await syncPeriods(p);
      await qc.invalidateQueries({ queryKey: ['periods'] });
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      const current = getPeriodForDate(periodConfigOf(p), todayIn(p.timezone));
      const periods = must(await supabase.from('periods').select('*'));
      if (needsClosing(periods, current.start) && closingShownFor.current !== current.start) {
        closingShownFor.current = current.start;
        router.push('/cierre');
      }
      onSynced?.();
    } catch {
      // Sin conexión: se reintenta al volver a la app
    } finally {
      running.current = false;
    }
  }, [profile.data, qc, router, onSynced]);

  useEffect(() => {
    run();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => sub.remove();
  }, [run]);

  return run;
}
