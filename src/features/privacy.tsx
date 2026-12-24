import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { formatMoney, spokenMoney, type Cents } from '@/lib/money';

/** Tocar el Saldo libre oculta/muestra los montos (se recuerda en el dispositivo). */
interface PrivacyValue {
  hidden: boolean;
  toggle: () => void;
}

const Ctx = createContext<PrivacyValue>({ hidden: false, toggle: () => undefined });
const KEY = 'stabl.hideAmounts';

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setHidden(v === '1'))
      .catch(() => undefined);
  }, []);
  const toggle = useCallback(() => {
    setHidden((h) => {
      AsyncStorage.setItem(KEY, h ? '0' : '1').catch(() => undefined);
      return !h;
    });
  }, []);
  const value = useMemo(() => ({ hidden, toggle }), [hidden, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const usePrivacy = () => useContext(Ctx);

/** Tapa los montos de un texto ya armado (ej. "Apartaste $2,000") si están ocultos. */
export function useMaskMoney(): (text: string) => string {
  const { hidden } = usePrivacy();
  return (text) => (hidden ? text.replace(/\$\s?[\d,]+(\.\d+)?/g, '$ •••') : text);
}

/** Da formato a un monto dentro de un texto, respetando "ocultar montos". */
/** Monto para VoiceOver ("3 mil 423 pesos"); si están ocultos, "monto oculto". */
export function useMoneySpoken(): (cents: Cents) => string {
  const { hidden } = usePrivacy();
  return (cents) => (hidden ? 'monto oculto' : spokenMoney(cents));
}

export function useMoneyText(): (cents: Cents) => string {
  const { hidden } = usePrivacy();
  return (cents) => (hidden ? '$ •••' : formatMoney(cents));
}
