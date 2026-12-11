export interface ParsedSetCookie {
  name: string;
  value: string;
  attributes: Record<string, string>;
}

/** Parses one Set-Cookie line. Attribute names come back lower case. */
export function parseSetCookie(line: string): ParsedSetCookie | null {
  const [pair, ...attrs] = line.split(';');
  if (!pair) return null;
  const eq = pair.indexOf('=');
  if (eq <= 0) return null;
  const attributes: Record<string, string> = {};
  for (const attr of attrs) {
    const [k, ...v] = attr.split('=');
    const key = k?.trim().toLowerCase();
    if (key) attributes[key] = v.join('=').trim();
  }
  return { name: pair.slice(0, eq).trim(), value: pair.slice(eq + 1).trim(), attributes };
}

/**
 * The host or domain a cookie belongs to, lower case, without a leading dot: its Domain attribute,
 * or the host that set it. Cookies with one name can live on several domains, so a cookie is
 * identified by name and domain together.
 */
export function cookieDomain(domainAttribute: string | undefined, setByHost: string): string {
  return (domainAttribute || setByHost).replace(/^\./, '').toLowerCase();
}

/** Lifetime in seconds from Max-Age or Expires, or null for a cookie that ends with the browser session. */
export function cookieLifetimeSeconds(
  attributes: Record<string, string>,
  setAt: number,
): number | null {
  const maxAge = attributes['max-age'];
  if (maxAge !== undefined && /^-?\d+$/.test(maxAge)) return Number(maxAge);
  const expires = attributes['expires'];
  if (expires) {
    const at = Date.parse(expires);
    if (!Number.isNaN(at)) return Math.round((at - setAt) / MS_PER_SECOND);
  }
  return null;
}

/** Identifies one cookie in the browser's jar: its name and the domain it belongs to. */
export function setCookieKey(
  name: string,
  domainAttribute: string | undefined,
  url: string,
): string {
  return `${name}|${cookieDomain(domainAttribute, hostnameFromUrl(url))}`;
}

function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

const MS_PER_SECOND = 1000;
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365 * DAY;
/** From this many days on, a lifetime reads better in years ("1 year", not "360 days"). */
const DAYS_SHOWN_AS_YEARS = 360;

function count(n: number, unit: string): string {
  const whole = Math.max(1, Math.round(n));
  return `${whole} ${unit}${whole === 1 ? '' : 's'}`;
}

/** A lifetime in words, e.g. "2 years", "30 days", "8 hours" or "20 minutes". */
export function describeLifetime(seconds: number | null): string {
  if (seconds === null) return 'until the browser closes';
  if (seconds <= 0) return 'already expired';
  if (seconds >= DAYS_SHOWN_AS_YEARS * DAY) return count(seconds / YEAR, 'year');
  if (seconds >= DAY) return count(seconds / DAY, 'day');
  if (seconds >= HOUR) return count(seconds / HOUR, 'hour');
  return count(seconds / MINUTE, 'minute');
}
