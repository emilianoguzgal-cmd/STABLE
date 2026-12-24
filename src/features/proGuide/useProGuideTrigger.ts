import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { usePlanControls } from '@/lib/plan';
import type { Plan } from '@/lib/planConfig';

import { PRO_GUIDE_SEEN_KEY, shouldOpenProGuide } from './proGuide';

/** Abre la guía de Pro cuando el usuario se vuelve Pro (hoy con "Simular Pro"; después, al pagar). */
export function useProGuideTrigger() {
  const router = useRouter();
  const { plan, ready } = usePlanControls();
  const prev = useRef<Plan | null>(null);

  useEffect(() => {
    if (!ready) return;
    const before = prev.current;
    prev.current = plan;
    if (plan !== 'pro' || before === 'pro') return;
    let alive = true;
    AsyncStorage.getItem(PRO_GUIDE_SEEN_KEY)
      .then((v) => {
        if (alive && shouldOpenProGuide({ prev: before, now: plan, seen: v === '1' })) {
          router.push('/pro-guia');
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [plan, ready, router]);
}
