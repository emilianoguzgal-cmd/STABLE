import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { canSimulatePro } from './appChannel';
import { hasFeature, type Plan, type ProFeature } from './planConfig';

export type { Plan, ProFeature } from './planConfig';

/**
 * FUENTE DEL PLAN.
 * Hoy: "Simular Pro" (interruptor guardado en el teléfono, solo en desarrollo/preview).
 * Para cobrar de verdad, se reemplaza SOLO `usePlanSource` por la de RevenueCat
 * (ver docs/PRO.md). El resto de la app solo usa `usePlan()` / `useHasFeature()`.
 */
const SIMULATE_KEY = 'stabl.simularPro';

interface PlanSourceValue {
  plan: Plan;
  /** Ya se leyó la fuente (evita parpadeos de "bloqueado"). */
  ready: boolean;
}

function usePlanSource(simulated: boolean | null): PlanSourceValue {
  if (!canSimulatePro) return { plan: 'free', ready: true };
  return { plan: simulated ? 'pro' : 'free', ready: simulated !== null };
}

interface PlanContextValue extends PlanSourceValue {
  canSimulate: boolean;
  simulatePro: boolean;
  setSimulatePro: (on: boolean) => void;
}

const PlanContext = createContext<PlanContextValue>({
  plan: 'free',
  ready: true,
  canSimulate: false,
  simulatePro: false,
  setSimulatePro: () => undefined,
});

export function PlanProvider({ children }: { children: ReactNode }) {
  const [simulated, setSimulated] = useState<boolean | null>(canSimulatePro ? null : false);

  useEffect(() => {
    if (!canSimulatePro) return;
    AsyncStorage.getItem(SIMULATE_KEY)
      .then((v) => setSimulated(v === '1'))
      .catch(() => setSimulated(false));
  }, []);

  const setSimulatePro = useCallback((on: boolean) => {
    if (!canSimulatePro) return;
    setSimulated(on);
    AsyncStorage.setItem(SIMULATE_KEY, on ? '1' : '0').catch(() => undefined);
  }, []);

  const { plan, ready } = usePlanSource(simulated);
  const value = useMemo<PlanContextValue>(
    () => ({
      plan,
      ready,
      canSimulate: canSimulatePro,
      simulatePro: simulated === true,
      setSimulatePro,
    }),
    [plan, ready, simulated, setSimulatePro],
  );
  return createElement(PlanContext.Provider, { value }, children);
}

/** "free" o "pro". */
export function usePlan(): Plan {
  return useContext(PlanContext).plan;
}

export function useIsPro(): boolean {
  return usePlan() === 'pro';
}

export function useHasFeature(feature: ProFeature): boolean {
  return hasFeature(usePlan(), feature);
}

/** Para Ajustes: interruptor "Simular Pro". */
export function usePlanControls() {
  return useContext(PlanContext);
}
