import { cookieDomain, parseSetCookie } from '../decode';
import type { SentCookie, SetCookie } from '../model';
import type { HarCookie } from './schema';

const SAME_SITE_VALUES = new Map([
  ['strict', 'Strict'],
  ['lax', 'Lax'],
  ['none', 'None'],
]);
const DOMAIN_SHAPE = /^\.?[a-z0-9-]+(?:\.[a-z0-9-]+)*$/i;
const DEFAULT_PATH = '/';

/** A cookie as the browser kept it, learned from a Set-Cookie answer earlier in the file. */
interface JarCookie {
  domain: string;
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite?: string;
}

/** The cookies set so far, by name. A HAR sends cookies without their flags; the jar fills them in. */
export type CookieJar = Map<string, JarCookie[]>;

function matchesHost(domain: string, host: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function sameSiteOf(value: string | null | undefined): string | undefined {
  return value ? SAME_SITE_VALUES.get(value.toLowerCase()) : undefined;
}

/**
 * Set-Cookie attributes from a HAR cookie object. Masking keeps attributes other than the path, so
 * only values that can be true are taken: a domain the setting host may use, a real date.
 */
function harAttributes(c: HarCookie, host: string): Record<string, string> {
  const a: Record<string, string> = {};
  if (c.domain && matchesHost(c.domain.replace(/^\./, '').toLowerCase(), host))
    a['domain'] = c.domain;
  if (c.path) a['path'] = c.path;
  const expires = c.expires ? Date.parse(c.expires) : NaN;
  if (!Number.isNaN(expires)) a['expires'] = new Date(expires).toUTCString();
  if (c.httpOnly) a['httponly'] = '';
  if (c.secure) a['secure'] = '';
  const sameSite = sameSiteOf(c.sameSite);
  if (sameSite) a['samesite'] = sameSite;
  return a;
}

/** Cookies an answer set: from its Set-Cookie headers, else from the HAR cookie list. */
export function cookiesSetBy(
  headers: Record<string, string>,
  harCookies: readonly HarCookie[] | null | undefined,
  host: string,
): SetCookie[] {
  const lines = (headers['set-cookie'] ?? '').split('\n').filter(Boolean);
  if (lines.length === 0) {
    return (harCookies ?? []).map((c) => ({
      name: c.name,
      value: c.value,
      attributes: harAttributes(c, host),
      blockedReasons: [],
    }));
  }
  return lines.flatMap((line) => {
    const parsed = parseSetCookie(line);
    return parsed ? [{ ...parsed, blockedReasons: [] }] : [];
  });
}

export function rememberCookies(jar: CookieJar, cookies: readonly SetCookie[], host: string): void {
  for (const c of cookies) {
    const a = c.attributes;
    const kept: JarCookie = {
      domain: cookieDomain(a['domain'], host),
      path: a['path'] || DEFAULT_PATH,
      httpOnly: 'httponly' in a,
      secure: 'secure' in a,
      sameSite: sameSiteOf(a['samesite']),
    };
    const others = (jar.get(c.name) ?? []).filter((k) => k.domain !== kept.domain);
    jar.set(c.name, [...others, kept]);
  }
}

function pairsOfCookieHeader(header: string | undefined): Array<{ name: string; value: string }> {
  return (header ?? '').split(';').flatMap((part) => {
    const eq = part.indexOf('=');
    return eq > 0 ? [{ name: part.slice(0, eq).trim(), value: part.slice(eq + 1).trim() }] : [];
  });
}

/**
 * Cookies a request sent: the HAR cookie list, else the Cookie header. Flags the file does not
 * give come from the jar, or default to "not set" when the cookie was made before the recording.
 */
export function cookiesSentBy(
  harCookies: readonly HarCookie[] | null | undefined,
  cookieHeader: string | undefined,
  host: string,
  jar: CookieJar,
): SentCookie[] {
  const listed = harCookies?.length ? harCookies : pairsOfCookieHeader(cookieHeader);
  return listed.map((c: HarCookie | { name: string; value: string }) => {
    const har: Partial<HarCookie> = c;
    // Some exporters fill flags with false when they only read the Cookie header. A cookie with
    // a real domain came from the browser's jar, so only then are its flags trusted.
    const full = !!har.domain && DOMAIN_SHAPE.test(har.domain);
    const known = full ? undefined : jar.get(c.name)?.findLast((k) => matchesHost(k.domain, host));
    return {
      name: c.name,
      value: c.value,
      domain: (full ? har.domain : known?.domain) ?? host,
      path: har.path || known?.path || DEFAULT_PATH,
      sameSite: sameSiteOf(har.sameSite) ?? known?.sameSite,
      httpOnly: (full ? har.httpOnly : known?.httpOnly) ?? false,
      secure: (full ? har.secure : known?.secure) ?? false,
      blockedReasons: [],
    };
  });
}
