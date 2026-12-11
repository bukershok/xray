export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
}

const JWT_PATTERN = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*$/;

export function looksLikeJwt(value: string): boolean {
  return JWT_PATTERN.test(value) && decodeJwt(value) !== null;
}

function decodePart(part: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Reads a JWT's header and claims. Does not check the signature. */
export function decodeJwt(token: string): DecodedJwt | null {
  const [h, p] = token.split('.');
  if (!h || !p) return null;
  const header = decodePart(h);
  const payload = decodePart(p);
  return header && payload ? { header, payload } : null;
}

/** Expiry in milliseconds, or null when the token has no numeric exp claim. */
export function jwtExpiry(jwt: DecodedJwt): number | null {
  const exp = jwt.payload['exp'];
  return typeof exp === 'number' ? exp * 1000 : null;
}

/** Finds a bearer JWT in an Authorization header value. */
export function bearerJwt(authorization: string | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(authorization ?? '');
  return match?.[1] && looksLikeJwt(match[1]) ? match[1] : null;
}
