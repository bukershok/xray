import { cookieDomain, cookieLifetimeSeconds, describeLifetime, setCookieKey } from '../decode';
import { looksLikeSessionCookie, storeReason, withheldReason } from '../knowledge';
import type { Exchange, Recording, SentCookie, SetCookie } from '../model';
import { hostnameOf, hostOf } from '../sites';
import { partyOf, partyRank } from '../sites';
import type { CookieRecord } from './types';

/** What the browser does when a cookie names no SameSite. */
const DEFAULT_SAME_SITE = 'Lax (browser default)';

function fromSet(c: SetCookie, ex: Exchange, startUrl: string): CookieRecord {
  const a = c.attributes;
  const reason = c.blockedReasons[0];
  const domain = cookieDomain(a['domain'], hostnameOf(ex.url));
  return {
    name: c.name,
    domain,
    path: a['path'] || '/',
    setByHost: hostOf(ex.url),
    setExchangeId: ex.id,
    httpOnly: 'httponly' in a,
    secure: 'secure' in a,
    sameSite: a['samesite'] || DEFAULT_SAME_SITE,
    lifetime: describeLifetime(cookieLifetimeSeconds(a, ex.startedAt)),
    refused: reason ? storeReason(reason).short : undefined,
    sentCount: 0,
    keptBackCount: 0,
    sentTo: [],
    login: looksLikeSessionCookie(c.name),
    party: partyOf(domain, startUrl),
  };
}

/** A cookie the browser sent that no answer in the recording set: a script on the page made it. */
function fromSent(c: SentCookie, ex: Exchange, startUrl: string): CookieRecord {
  const domain = cookieDomain(c.domain, '');
  return {
    name: c.name,
    domain,
    path: c.path,
    firstSentExchangeId: ex.id,
    httpOnly: c.httpOnly,
    secure: c.secure,
    sameSite: c.sameSite ?? DEFAULT_SAME_SITE,
    lifetime: 'not known',
    sentCount: 0,
    keptBackCount: 0,
    sentTo: [],
    login: looksLikeSessionCookie(c.name),
    party: partyOf(domain, startUrl),
  };
}

function countSent(record: CookieRecord, c: SentCookie, ex: Exchange): void {
  if (!c.blockedReasons.length) {
    record.sentCount++;
    const host = hostOf(ex.url);
    if (!record.sentTo.includes(host)) record.sentTo.push(host);
  } else if (withheldReason(c)) {
    // Cookies meant for another host or path are not counted: the browser did its job.
    record.keptBackCount++;
  }
}

/** Every cookie of the session: who set it, how it is protected, and where it was sent. The site's own come first, login cookies on top. */
export function cookieInventory(recording: Recording): CookieRecord[] {
  const jar = new Map<string, CookieRecord>();
  for (const ex of recording.exchanges) {
    for (const c of ex.cookiesSent) {
      const key = `${c.name}|${cookieDomain(c.domain, '')}`;
      const record = jar.get(key) ?? fromSent(c, ex, recording.startUrl);
      jar.set(key, record);
      countSent(record, c, ex);
    }
    for (const c of ex.cookiesSet) {
      const key = setCookieKey(c.name, c.attributes['domain'], ex.url);
      const seen = jar.get(key);
      // The first Set-Cookie tells where the cookie came from; later ones only update it.
      if (!seen || !seen.setExchangeId) {
        const record = fromSet(c, ex, recording.startUrl);
        jar.set(key, seen ? { ...record, ...counts(seen) } : record);
      }
    }
  }
  return [...jar.values()].sort(
    (a, b) => partyRank(a.party) - partyRank(b.party) || Number(b.login) - Number(a.login),
  );
}

function counts(r: CookieRecord): Pick<CookieRecord, 'sentCount' | 'keptBackCount' | 'sentTo'> {
  return { sentCount: r.sentCount, keptBackCount: r.keptBackCount, sentTo: r.sentTo };
}
