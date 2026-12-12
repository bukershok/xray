import { decodeJwt, looksLikeJwt } from '../decode';
import { looksLikeSessionCookie, TOKEN_PARAMS } from '../knowledge';
import type { Exchange, Recording } from '../model';
import { isOtherSite } from '../sites';
import { bodyFields, urlValues } from './carried-values';

export type SecretKind = 'jwt' | 'cookie' | 'token';

/** A login secret of the session, from the first place it was seen. */
export interface KnownSecret {
  name: string;
  value: string;
  kind: SecretKind;
  /** The request that showed it first; undefined when it was first seen in browser storage. */
  exchangeId?: string;
  at: number;
  /** The iss claim of a JWT, when it is a web address. */
  issuer?: string;
  /** Addresses of the sites meant to hold it: where it first appeared, its issuer, the start page. */
  owners: string[];
}

/** Names that carry a token. A password is not a token; the sign-in code of OAuth is one. */
const TOKEN_NAMES = new Set([...TOKEN_PARAMS, 'code'].filter((n) => n !== 'password'));
const SECRET_HEADERS = ['authorization', 'x-api-key', 'api-key', 'x-auth-token'];
/** Shorter values match too much by chance, e.g. "true" or a small number. */
export const MIN_SECRET_LENGTH = 16;
/** A value the masking module hid, with its short tag: equal tags mean likely equal values. */
const MASKED_TAG = /^•{4}#[0-9a-f]{4}$/;

/** Long enough to be matched by value without matching by chance. */
export function isMatchable(value: string): boolean {
  return MASKED_TAG.test(value) || (value.length >= MIN_SECRET_LENGTH && !value.includes('•'));
}

/** seenAt: the addresses of the sites that showed it (one, or two for a redirect). */
type Sighting = Omit<KnownSecret, 'owners' | 'issuer'> & { seenAt: string[] };

function resolve(url: string, base: string): string {
  try {
    return new URL(url, base).toString();
  } catch {
    return base;
  }
}

function kindOf(value: string, fallback: SecretKind): SecretKind {
  return looksLikeJwt(value) ? 'jwt' : fallback;
}

function namedTokens(pairs: Array<[string, string]>, ex: Exchange, seenAt: string[]): Sighting[] {
  return pairs
    .filter(([name, value]) => TOKEN_NAMES.has(name.toLowerCase()) || looksLikeJwt(value))
    .map(([name, value]) => ({
      name: name || 'token',
      value,
      kind: kindOf(value, 'token'),
      exchangeId: ex.id,
      at: ex.startedAt,
      seenAt,
    }));
}

function cookieSightings(ex: Exchange): Sighting[] {
  const cookies = [...ex.cookiesSet, ...ex.cookiesSent].filter(
    (c) =>
      !c.blockedReasons.length &&
      (looksLikeSessionCookie(c.name, c.value) || looksLikeJwt(c.value)),
  );
  return cookies.map((c) => ({
    name: c.name,
    value: c.value,
    kind: kindOf(c.value, 'cookie'),
    exchangeId: ex.id,
    at: ex.startedAt,
    seenAt: [ex.url],
  }));
}

function headerSightings(ex: Exchange): Sighting[] {
  const out: Sighting[] = [];
  for (const name of SECRET_HEADERS) {
    const value = ex.requestHeaders[name]?.replace(/^(Bearer|Token)\s+/i, '');
    if (!value) continue;
    out.push({
      name,
      value,
      kind: kindOf(value, 'token'),
      exchangeId: ex.id,
      at: ex.startedAt,
      seenAt: [ex.url],
    });
  }
  return out;
}

function exchangeSightings(ex: Exchange): Sighting[] {
  // A redirect hands what is in its Location from the server that made it to the site it names,
  // e.g. a sign-in code from the provider to the app's (or a sign-in broker's) callback.
  const location = ex.redirectTo
    ? namedTokens(urlValues(ex.redirectTo), ex, [ex.url, resolve(ex.redirectTo, ex.url)])
    : [];
  return [
    ...location,
    ...namedTokens(urlValues(ex.url), ex, [ex.url]),
    ...namedTokens(bodyFields(ex.postData), ex, [ex.url]),
    ...headerSightings(ex),
    ...cookieSightings(ex),
  ];
}

function storageSightings(recording: Recording): Sighting[] {
  return recording.storage
    .filter((s) => TOKEN_NAMES.has(s.key.toLowerCase()) || looksLikeJwt(s.value))
    .map((s) => ({
      name: s.key,
      value: s.value,
      kind: kindOf(s.value, 'token'),
      at: s.writtenAt,
      seenAt: [s.origin],
    }));
}

function issuerOf(value: string): string | undefined {
  const iss = looksLikeJwt(value) ? decodeJwt(value)?.payload['iss'] : undefined;
  return typeof iss === 'string' && /^https?:\/\//i.test(iss) ? iss : undefined;
}

/** Every login secret of the session, once per value, from the place it was first seen. */
export function knownSecrets(recording: Recording): KnownSecret[] {
  const exchanges = [...recording.exchanges].sort((a, b) => a.startedAt - b.startedAt);
  const sightings = [...exchanges.flatMap(exchangeSightings), ...storageSightings(recording)];
  const byValue = new Map<string, KnownSecret>();
  for (const { seenAt, ...s } of sightings.sort((a, b) => a.at - b.at)) {
    if (!isMatchable(s.value) || byValue.has(s.value)) continue;
    const issuer = issuerOf(s.value);
    const owners = [...seenAt, recording.startUrl, ...(issuer ? [issuer] : [])];
    byValue.set(s.value, { ...s, issuer, owners });
  }
  return [...byValue.values()];
}

/** True when the address belongs to none of the sites meant to hold the secret. */
export function isStranger(secret: KnownSecret, url: string): boolean {
  return secret.owners.every((owner) => isOtherSite(url, owner));
}
