import { setCookieKey } from '../decode';
import { looksLikeSessionCookie } from '../knowledge';
import type { Exchange, SetCookie } from '../model';
import { siteOf } from '../sites';

export interface SessionCookieSet {
  cookie: SetCookie;
  exchange: Exchange;
}

/**
 * Login-like cookies the browser stored, the first time each was set (by name and domain),
 * grouped by the site that set them. Rules report one finding per site, not one per cookie.
 */
export function sessionCookiesBySite(exchanges: Exchange[]): Map<string, SessionCookieSet[]> {
  const seen = new Set<string>();
  const bySite = new Map<string, SessionCookieSet[]>();
  for (const ex of exchanges) {
    for (const c of ex.cookiesSet) {
      if (c.blockedReasons.length || !looksLikeSessionCookie(c.name, c.value)) continue;
      const key = setCookieKey(c.name, c.attributes['domain'], ex.url);
      if (seen.has(key)) continue;
      seen.add(key);
      const site = siteOf(ex.url);
      bySite.set(site, [...(bySite.get(site) ?? []), { cookie: c, exchange: ex }]);
    }
  }
  return bySite;
}

/** "a, b and c", or "a, b, c and 4 more" when the list is long. */
export function nameList(names: string[], max = 5): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length > max) return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
