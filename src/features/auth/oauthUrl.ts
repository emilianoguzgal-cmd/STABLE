/** Utilidades puras del regreso de OAuth (sin React Native, para poder probarlas). */

export type AuthCallback =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'code'; code: string }
  | { kind: 'error'; message: string };

function parseParams(part: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const pair of part.split('&')) {
    if (!pair) continue;
    const idx = pair.indexOf('=');
    const rawKey = idx === -1 ? pair : pair.slice(0, idx);
    const rawVal = idx === -1 ? '' : pair.slice(idx + 1);
    const decode = (s: string) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, ' '));
      } catch {
        return s;
      }
    };
    out.set(decode(rawKey), decode(rawVal));
  }
  return out;
}

/**
 * Lee la URL a la que Supabase regresa después de Google:
 * - flujo implícito: `#access_token=…&refresh_token=…`
 * - flujo PKCE: `?code=…`
 * - error: `?error=…&error_description=…` (o en el fragmento)
 */
export function parseAuthCallback(url: string): AuthCallback | null {
  const hashIdx = url.indexOf('#');
  const hash = hashIdx === -1 ? '' : url.slice(hashIdx + 1);
  const beforeHash = hashIdx === -1 ? url : url.slice(0, hashIdx);
  const qIdx = beforeHash.indexOf('?');
  const query = qIdx === -1 ? '' : beforeHash.slice(qIdx + 1);
  const params = parseParams(query);
  for (const [k, v] of parseParams(hash)) params.set(k, v);

  const error = params.get('error_description') || params.get('error');
  if (error) return { kind: 'error', message: error };
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'tokens', accessToken, refreshToken };
  const code = params.get('code');
  if (code) return { kind: 'code', code };
  return null;
}

/** Respuesta de `GET /auth/v1/settings`: ¿Google está activado en Supabase? */
export function googleProviderEnabled(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object' || !('external' in settings)) return false;
  const external = settings.external;
  if (!external || typeof external !== 'object' || !('google' in external)) return false;
  return external.google === true;
}
