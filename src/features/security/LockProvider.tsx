import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { getLockMode, isLockConfigured, LOCK_MODE_MS } from './pin';

/**
 * Bloqueo de la app: al abrir (si hay PIN/biometría) y al volver de segundo plano
 * según el tiempo elegido (inmediato, 1 min, 5 min, desactivado).
 */
interface LockValue {
  locked: boolean;
  unlock: () => void;
  /** Releer configuración (después de cambiar PIN o modo) */
  refresh: () => Promise<void>;
}

/** Evita bloquear justo después de que el usuario creó su PIN (fin del onboarding). */
let skipStartLock = false;
export function suppressStartLock() {
  skipStartLock = true;
}

const Ctx = createContext<LockValue>({
  locked: false,
  unlock: () => undefined,
  refresh: async () => undefined,
});

export function LockProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const [locked, setLocked] = useState(false);
  const backgroundAt = useRef<number | null>(null);
  const checkedStart = useRef(false);

  const shouldLock = useCallback(async (elapsedMs: number | null) => {
    if (!(await isLockConfigured())) return false;
    const ms = LOCK_MODE_MS[await getLockMode()];
    if (ms === null) return false;
    return elapsedMs === null || elapsedMs >= ms;
  }, []);

  useEffect(() => {
    // Si no está habilitado, `locked` se ignora (ver value)
    if (!enabled) return;
    if (!checkedStart.current) {
      checkedStart.current = true;
      if (skipStartLock) {
        skipStartLock = false;
      } else {
        shouldLock(null)
          .then(setLocked)
          .catch(() => setLocked(false));
      }
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        if (backgroundAt.current === null) backgroundAt.current = Date.now();
      } else if (state === 'active') {
        const since = backgroundAt.current;
        backgroundAt.current = null;
        if (since !== null) {
          shouldLock(Date.now() - since)
            .then((l) => {
              if (l) setLocked(true);
            })
            .catch(() => undefined);
        }
      }
    });
    return () => sub.remove();
  }, [enabled, shouldLock]);

  const value = useMemo<LockValue>(
    () => ({
      locked: enabled && locked,
      unlock: () => setLocked(false),
      refresh: async () => {
        backgroundAt.current = null;
      },
    }),
    [enabled, locked],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLock = () => useContext(Ctx);
