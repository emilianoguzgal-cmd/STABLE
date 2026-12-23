import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useHasFeature } from '@/lib/plan';

import { lightPalette, paletteFor, type AccentId, type Palette } from './colors';

export { ACCENTS, ACCENT_IDS, type AccentId } from './colors';

export type ThemeMode = 'system' | 'light' | 'dark';

/** Alto mínimo de cualquier cosa que se toca. */
export const touch = 48;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const fontSize = { xs: 13, sm: 15, md: 17, lg: 19, xl: 23, xxl: 28, hero: 44 } as const;

interface ThemeValue {
  colors: Palette;
  isDark: boolean;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** Tema de color elegido (sin Pro se usa celeste) */
  accent: AccentId;
  setAccent: (accent: AccentId) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);
const STORAGE_KEY = 'stabl.themeMode';
const ACCENT_KEY = 'stabl.accent';
const isAccent = (v: unknown): v is AccentId =>
  v === 'celeste' || v === 'menta' || v === 'lavanda' || v === 'durazno';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [chosen, setChosen] = useState<AccentId>('celeste');
  const canTheme = useHasFeature('temas');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
      })
      .catch(() => undefined);
    AsyncStorage.getItem(ACCENT_KEY)
      .then((v) => {
        if (isAccent(v)) setChosen(v);
      })
      .catch(() => undefined);
  }, []);

  const setAccent = useCallback((next: AccentId) => {
    setChosen(next);
    AsyncStorage.setItem(ACCENT_KEY, next).catch(() => undefined);
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
    // Sin Pro se conserva la elección guardada, pero se ve celeste
    const accent: AccentId = canTheme ? chosen : 'celeste';
    return { colors: paletteFor(isDark, accent), isDark, mode, setMode, accent, setAccent };
  }, [mode, system, setMode, canTheme, chosen, setAccent]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      colors: lightPalette,
      isDark: false,
      mode: 'light',
      setMode: () => undefined,
      accent: 'celeste',
      setAccent: () => undefined,
    };
  }
  return ctx;
}
