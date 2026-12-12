import { createHash } from 'node:crypto';
import { decodeJwt, looksLikeJwt, parseFormBody } from '../decode';
import { TOKEN_PARAMS } from '../knowledge';
import type { Exchange, Recording } from '../model';
import { hostOf, pathOf, searchParamsOf } from '../sites';
import { partyOf, partyRank } from '../sites';
import { useFromClaims, useFromNames } from './token-use';
import type { TokenPlace, TokenRecord } from './types';

const TAG_LENGTH = 6;
const MS_PER_SECOND = 1000;
/** Names that carry a token. A password is not a token; the sign-in code of OAuth is one. */
const TOKEN_NAMES = new Set([...TOKEN_PARAMS, 'code'].filter((n) => n !== 'password'));
const SECRET_HEADERS = ['authorization', 'x-api-key', 'api-key', 'x-auth-token'];

interface Sighting {
  value: string;
  place: TokenPlace;
  name: string;
  where: string;
  /** Host or origin where it was seen, to tell the site's own from others. */
  host: string;
  exchangeId?: string;
  at: number;
}

function isToken(name: string, value: string): boolean {
  return value.length > 0 && (TOKEN_NAMES.has(name.toLowerCase()) || looksLikeJwt(value));
}

function fromParams(params: Iterable<[string, string]>, base: Omit<Sighting, 'value' | 'name'>) {
  return [...params]
    .filter(([k, v]) => isToken(k, v))
    .map(([name, value]) => ({ ...base, name, value }));
}

function fragmentParams(url: string): URLSearchParams {
  const hash = url.indexOf('#');
  return new URLSearchParams(hash < 0 ? '' : url.slice(hash + 1));
}

function bodyParams(body: string | undefined): Array<[string, string]> {
  if (!body) return [];
  try {
    const json: unknown = JSON.parse(body);
    if (json && typeof json === 'object' && !Array.isArray(json)) {
      return Object.entries(json).filter((e): e is [string, string] => typeof e[1] === 'string');
    }
  } catch {
    // Not JSON: read it as a form below.
  }
  return [...(parseFormBody(body) ?? [])];
}

function fromExchange(ex: Exchange): Sighting[] {
  const host = hostOf(ex.url);
  const base = { exchangeId: ex.id, at: ex.startedAt, host };
  const where = `${host}${pathOf(ex.url)}`;
  const found: Sighting[] = [
    ...fromParams(searchParamsOf(ex.url), {
      ...base,
      place: 'address',
      where: `Address of ${where}`,
    }),
    ...fromParams(fragmentParams(ex.url), {
      ...base,
      place: 'address',
      where: `Address of ${where}`,
    }),
    ...fromParams(bodyParams(ex.postData), {
      ...base,
      place: 'body',
      where: `Sent in the body to ${where}`,
    }),
  ];
  for (const name of SECRET_HEADERS) {
    const raw = ex.requestHeaders[name];
    const value = raw?.replace(/^(Bearer|Token)\s+/i, '');
    if (value)
      found.push({ ...base, value, name, place: 'header', where: `${name} header to ${host}` });
  }
  for (const c of ex.cookiesSet) {
    if (looksLikeJwt(c.value)) {
      found.push({
        ...base,
        value: c.value,
        name: c.name,
        place: 'cookie',
        where: `Cookie set by ${host}`,
      });
    }
  }
  return found;
}

function fromStorage(recording: Recording): Sighting[] {
  return recording.storage
    .filter((s) => isToken(s.key, s.value) || looksLikeJwt(s.value))
    .map((s) => ({
      value: s.value,
      place: 'storage' as const,
      name: s.key,
      where: `${s.area === 'local' ? 'Local' : 'Session'} storage of ${s.origin}`,
      host: s.origin,
      at: s.writtenAt,
    }));
}

function claim(claims: Record<string, unknown> | undefined, name: string): string | undefined {
  const v = claims?.[name];
  if (typeof v === 'string') return v;
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(', ') : undefined;
}

/** A time claim (seconds since 1970) in milliseconds. */
function timeClaim(claims: Record<string, unknown> | undefined, name: string): number | undefined {
  const v = claims?.[name];
  return typeof v === 'number' ? v * MS_PER_SECOND : undefined;
}

function newRecord(value: string, tag: string): TokenRecord {
  const claims = looksLikeJwt(value) ? decodeJwt(value)?.payload : undefined;
  return {
    tag,
    kind: claims ? 'jwt' : 'opaque',
    issuer: claim(claims, 'iss'),
    audience: claim(claims, 'aud'),
    expiresAt: timeClaim(claims, 'exp'),
    issuedAt: timeClaim(claims, 'iat'),
    notBefore: timeClaim(claims, 'nbf'),
    use: useFromClaims(claims),
    party: 'third',
    seen: [],
  };
}

/** Every token of the session, followed from place to place by a hash of its value. The site's own come first. */
export function tokenInventory(recording: Recording): TokenRecord[] {
  const sightings = [...recording.exchanges.flatMap(fromExchange), ...fromStorage(recording)];
  const byTag = new Map<string, TokenRecord>();
  for (const s of sightings.sort((a, b) => a.at - b.at)) {
    const tag = createHash('sha256').update(s.value).digest('hex').slice(0, TAG_LENGTH);
    const record = byTag.get(tag) ?? newRecord(s.value, tag);
    byTag.set(tag, record);
    if (partyOf(s.host, recording.startUrl) === 'first') record.party = 'first';
    record.seen.push({
      place: s.place,
      name: s.name,
      where: s.where,
      exchangeId: s.exchangeId,
      at: s.at,
    });
  }
  for (const record of byTag.values()) {
    record.use = useFromNames(record.seen.map((s) => s.name)) ?? record.use;
  }
  return [...byTag.values()].sort((a, b) => partyRank(a.party) - partyRank(b.party));
}
