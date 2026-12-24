import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { env, isSupabaseConfigured } from '@/lib/env';

import {
  flushNow,
  getOfflineStatus,
  outbox,
  setOnlineStatus,
  subscribeOfflineStatus,
  type OfflineStatus,
} from './runtime';

/**
 * "Hay internet" = responde nuestro Supabase (cualquier respuesta menor a 500).
 * Así no dependemos de servidores de terceros para saber si hay conexión.
 */
if (isSupabaseConfigured && Platform.OS !== 'web') {
  NetInfo.configure({
    reachabilityUrl: `${env.supabaseUrl}/auth/v1/health`,
    reachabilityMethod: 'GET',
    reachabilityTest: async (res) => res.status > 0 && res.status < 500,
    reachabilityShortTimeout: 5_000,
    reachabilityLongTimeout: 60_000,
    reachabilityRequestTimeout: 10_000,
  });
}

/**
 * Conexión. En el celular, NetInfo: sin red o sin salida a internet = sin conexión.
 * En web, los eventos online/offline del navegador (NetInfo web no siempre los avisa).
 */
onlineManager.setEventListener((setOnline) => {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return () => undefined;
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }
  return NetInfo.addEventListener((state) => {
    setOnline(state.isConnected !== false && state.isInternetReachable !== false);
  });
});

/** Escucha la conexión y sube lo pendiente al volver el internet o al abrir la app. */
export function OfflineProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    setOnlineStatus(onlineManager.isOnline());
    outbox
      .load()
      .then(() => flushNow())
      .catch(() => undefined);
    const offOnline = onlineManager.subscribe((online) => {
      setOnlineStatus(online);
      if (online) flushNow().catch(() => undefined);
    });
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') flushNow().catch(() => undefined);
    });
    // Si un intento falló por red sin que NetInfo lo notara, reintenta cada minuto
    const timer = setInterval(() => {
      if (outbox.size > 0) flushNow().catch(() => undefined);
    }, 60_000);
    return () => {
      offOnline();
      app.remove();
      clearInterval(timer);
    };
  }, []);
  return <>{children}</>;
}

export function useOfflineStatus(): OfflineStatus {
  return useSyncExternalStore(subscribeOfflineStatus, getOfflineStatus, getOfflineStatus);
}
