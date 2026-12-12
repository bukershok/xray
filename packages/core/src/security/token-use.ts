import type { TokenUse } from './types';

/** Claims only an OpenID Connect ID token has: they tie it to one sign-in. */
const ID_TOKEN_CLAIMS = ['nonce', 'at_hash'];
/** Claims that list what an access token allows. */
const ACCESS_TOKEN_CLAIMS = ['scope', 'scp'];

/**
 * What a token is for, from the names it was seen under: refresh_token, id_token, access_token,
 * or the Authorization header (used to call an API). The names win over the claims, because
 * some identity providers put ID-token claims in access tokens too.
 */
export function useFromNames(names: string[]): TokenUse | undefined {
  const words = names.map((n) => n.toLowerCase().replace(/[^a-z]/g, ''));
  if (words.some((w) => w.includes('refresh'))) return 'refresh';
  if (words.some((w) => w.includes('idtoken'))) return 'id';
  if (words.some((w) => w.includes('access') || w === 'authorization')) return 'access';
  return undefined;
}

/** What a JWT is for, from its claims alone. Undefined when they do not tell. */
export function useFromClaims(claims: Record<string, unknown> | undefined): TokenUse | undefined {
  if (!claims) return undefined;
  if (ID_TOKEN_CLAIMS.some((c) => c in claims)) return 'id';
  return ACCESS_TOKEN_CLAIMS.some((c) => c in claims) ? 'access' : undefined;
}
