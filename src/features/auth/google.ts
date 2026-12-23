import { useQuery } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { env, isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase/client';

import { googleProviderEnabled, parseAuthCallback } from './oauthUrl';

/**
 * Login con Google vía Supabase Auth (OAuth) que funciona en Expo Go:
 * 1. Supabase nos da la URL de Google (sin abrirla: skipBrowserRedirect).
 * 2. La abrimos con WebBrowser.openAuthSessionAsync, que espera el regreso a la app.
 * 3. Supabase regresa a `exp://…/--/auth/callback` (Expo Go) o `stabl://auth/callback`
 *    (builds) con la sesión; la guardamos con setSession / exchangeCodeForSession.
 * En Supabase → Redirect URLs deben estar `exp://**` y `stabl://**` (docs/GOOGLE_LOGIN.md).
 */
export function googleRedirectUrl(): string {
  return Linking.createURL('auth/callback');
}

export type GoogleResult = 'ok' | 'cancel';

export async function signInWithGoogle(): Promise<GoogleResult> {
  const redirectTo = googleRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw new Error(error.message);
  if (!data.url) throw new Error('Sin URL de Google');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return 'cancel';

  const parsed = parseAuthCallback(result.url);
  if (!parsed) throw new Error('Respuesta de Google incompleta');
  if (parsed.kind === 'error') throw new Error(parsed.message);
  if (parsed.kind === 'code') {
    const { error: e } = await supabase.auth.exchangeCodeForSession(parsed.code);
    if (e) throw new Error(e.message);
    return 'ok';
  }
  const { error: e } = await supabase.auth.setSession({
    access_token: parsed.accessToken,
    refresh_token: parsed.refreshToken,
  });
  if (e) throw new Error(e.message);
  return 'ok';
}

/** El botón de Google solo aparece cuando ya está activado en Supabase. */
export function useGoogleEnabled(): boolean {
  const q = useQuery({
    queryKey: ['auth', 'googleEnabled'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60_000,
    retry: 0,
    queryFn: async () => {
      const res = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: env.supabaseAnonKey },
      });
      if (!res.ok) return false;
      return googleProviderEnabled(await res.json());
    },
  });
  return q.data === true;
}
