import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { resetAnalytics } from '@/lib/analyticsClient';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase/client';

import { clearSecurity } from '../security/pin';
import { clearOffline } from '../offline/runtime';

interface AuthValue {
  session: Session | null;
  userId: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) setSession(data.session);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) queryClient.clear();
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      userId: session?.user.id ?? null,
      loading,
      signOut: async () => {
        // El PIN es de esta cuenta en este teléfono: se borra al salir
        await clearSecurity().catch(() => undefined);
        await supabase.auth.signOut();
        resetAnalytics();
        // Lo guardado en el celular era de esa cuenta
        await clearOffline().catch(() => undefined);
        queryClient.clear();
      },
    }),
    [session, loading, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fuera de AuthProvider');
  return ctx;
}

/** Para pantallas dentro de la zona protegida: siempre hay usuario. */
export function useUserId(): string {
  const { userId } = useAuth();
  if (!userId) throw new Error('Se requiere sesión');
  return userId;
}

/** Traduce errores de Supabase Auth a mensajes amables. */
export function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'Ese correo ya tiene cuenta. Intenta iniciar sesión.';
  if (m.includes('password')) return 'La contraseña debe tener al menos 8 caracteres.';
  if (m.includes('network') || m.includes('fetch'))
    return 'No pudimos conectarnos. Revisa tu internet e intenta de nuevo.';
  if (m.includes('email')) return 'Revisa que el correo esté bien escrito.';
  return 'Algo salió mal. Intenta de nuevo en un momento.';
}
