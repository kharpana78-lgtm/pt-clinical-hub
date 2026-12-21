/**
 * Supabase access-token verification for the Cloudflare Functions.
 *
 * Supabase signs access tokens with an asymmetric key pair (ES256/RS256) and publishes
 * the public keys at /auth/v1/.well-known/jwks.json. Verify against the JWKS, never
 * against a shared secret baked into the Worker, and never trust the token payload
 * without a signature check.
 *
 * Dependency: `npm i jose` (kept out of the security harness so the tests run with no
 * network and no crypto setup).
 */
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

export interface VerifiedUser {
  userId: string;
  role: string;
  email?: string;
}

export interface TokenVerifier {
  (token: string): Promise<VerifiedUser | null>;
}

export function createSupabaseVerifier(options: {
  supabaseUrl: string;
  audience?: string;
  issuer?: string;
}): TokenVerifier {
  const base = options.supabaseUrl.replace(/\/+$/, '');
  const jwks = createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`));
  const issuer = options.issuer ?? `${base}/auth/v1`;
  const audience = options.audience ?? 'authenticated';

  return async (token: string): Promise<VerifiedUser | null> => {
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer,
        audience,
        algorithms: ['ES256', 'RS256'],
        clockTolerance: 5,
        maxTokenAge: '1h',
      });
      const sub = typeof payload.sub === 'string' ? payload.sub : null;
      if (!sub || !/^[0-9a-f-]{36}$/i.test(sub)) return null;
      const role = typeof (payload as JWTPayload).role === 'string' ? String((payload as JWTPayload).role) : 'authenticated';
      // A service_role token must never reach a user-facing endpoint, even if valid.
      if (role !== 'authenticated') return null;
      return {
        userId: sub,
        role,
        email: typeof payload.email === 'string' ? payload.email : undefined,
      };
    } catch {
      return null;
    }
  };
}
