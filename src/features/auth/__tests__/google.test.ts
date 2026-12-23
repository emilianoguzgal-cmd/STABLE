import { googleProviderEnabled, parseAuthCallback } from '../oauthUrl';

describe('parseAuthCallback', () => {
  it('lee los tokens del fragmento (flujo implícito)', () => {
    const r = parseAuthCallback(
      'exp://u.expo.dev/abc/--/auth/callback#access_token=AAA&refresh_token=RRR&expires_in=3600&token_type=bearer',
    );
    expect(r).toEqual({ kind: 'tokens', accessToken: 'AAA', refreshToken: 'RRR' });
  });

  it('lee el código (flujo PKCE)', () => {
    expect(parseAuthCallback('stabl://auth/callback?code=xyz')).toEqual({
      kind: 'code',
      code: 'xyz',
    });
  });

  it('regresa el error con su descripción', () => {
    const r = parseAuthCallback(
      'exp://x/--/auth/callback?error=access_denied&error_description=User+denied%20access',
    );
    expect(r).toEqual({ kind: 'error', message: 'User denied access' });
  });

  it('error en el fragmento también cuenta', () => {
    const r = parseAuthCallback('exp://x/--/auth/callback#error=server_error');
    expect(r).toEqual({ kind: 'error', message: 'server_error' });
  });

  it('sin datos útiles → null', () => {
    expect(parseAuthCallback('exp://x/--/auth/callback')).toBeNull();
    expect(parseAuthCallback('exp://x/--/auth/callback#access_token=solo')).toBeNull();
  });
});

describe('googleProviderEnabled', () => {
  it('lee external.google de /auth/v1/settings', () => {
    expect(googleProviderEnabled({ external: { google: true } })).toBe(true);
    expect(googleProviderEnabled({ external: { google: false } })).toBe(false);
    expect(googleProviderEnabled({})).toBe(false);
    expect(googleProviderEnabled(null)).toBe(false);
  });
});
