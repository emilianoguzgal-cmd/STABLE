import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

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
