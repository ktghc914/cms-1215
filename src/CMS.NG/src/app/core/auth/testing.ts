import { AUTH_PROFILE_KEY, AuthProfile } from './auth.service';

function base64Url(json: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/={1,2}$/, '');
}

/** An unsigned JWT-shaped token for specs (the UI never checks the signature). Expires in 1 h by default. */
export function makeToken(claims: Record<string, unknown> = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: 'admin@example.com', name: 'Admin User', iat: now, exp: now + 3600, ...claims };
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(payload)}.signature`;
}

export function makeProfile(claims: Record<string, unknown> = {}): AuthProfile {
  return {
    userId: (claims['sub'] as string) ?? 'admin@example.com',
    userName: (claims['name'] as string) ?? 'Admin User',
    accessToken: makeToken(claims),
  };
}

/** Puts a signed-in profile in session storage (call before the AuthService is created). */
export function signIn(claims: Record<string, unknown> = {}): AuthProfile {
  const profile = makeProfile(claims);
  sessionStorage.setItem(AUTH_PROFILE_KEY, JSON.stringify(profile));
  return profile;
}
