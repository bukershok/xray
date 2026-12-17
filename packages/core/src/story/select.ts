import { setCookieKey } from '../decode';
import { withheldReason } from '../knowledge';
import type { Exchange } from '../model';

const IGNORED_SCHEMES = /^(about|data|blob|chrome|chrome-error|devtools):/;
/** Files that build the page. They become steps only when they fail. */
const ASSET_TYPES = new Set([
  'Script',
  'Stylesheet',
  'Image',
  'Font',
  'Media',
  'Manifest',
  'TextTrack',
]);

/**
 * Chrome asks every site for /favicon.ico by itself, for the tab's icon. Most sites answer 404.
 * The page did not ask for it, so it is not a step.
 */
function isFaviconProbe(ex: Exchange): boolean {
  return (
    ex.resourceType === 'Other' && ex.initiatorType === 'other' && /\/favicon\.ico$/.test(ex.url)
  );
}

export function isDocument(ex: Exchange): boolean {
  return ex.resourceType === 'Document' && !IGNORED_SCHEMES.test(ex.url);
}

/**
 * Background requests worth a step: failures, errors, credentials, a cookie set for the first
 * time, and cookies kept back for a reason other than "not meant for this address".
 */
function isNotableCall(ex: Exchange, firstCookie: boolean): boolean {
  if (ex.resourceType === 'Preflight' || IGNORED_SCHEMES.test(ex.url)) return false;
  if (isFaviconProbe(ex)) return false;
  if (ex.failure && !ex.failure.canceled) return true;
  if ((ex.response?.status ?? 0) >= 400) return true;
  if (ASSET_TYPES.has(ex.resourceType)) return false;
  if (ex.requestHeaders['authorization']) return true;
  if (firstCookie || ex.cookiesSet.some((c) => c.blockedReasons.length > 0)) return true;
  return ex.cookiesSent.some((c) => withheldReason(c));
}

export function selectSteps(exchanges: Exchange[]): Exchange[] {
  const seen = new Set<string>();
  return exchanges.filter((ex) => {
    let firstCookie = false;
    for (const c of ex.cookiesSet) {
      const key = setCookieKey(c.name, c.attributes['domain'], ex.url);
      if (!seen.has(key)) firstCookie = true;
      seen.add(key);
    }
    return isDocument(ex) || isNotableCall(ex, firstCookie);
  });
}
