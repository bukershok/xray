import { hostnameOf, registrableDomain } from './site';

/** 'first' when a host belongs to the site the recording started on, else 'third'. */
export type Party = 'first' | 'third';

/** The domain a host, a cookie domain (".shop.com") or an address belongs to. */
function domainOf(hostOrUrl: string): string {
  const bare = hostOrUrl.replace(/^\./, '');
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(bare) ? bare : `http://${bare}`;
  return registrableDomain(hostnameOf(url).toLowerCase());
}

/**
 * Whether a host belongs to the site the recording started on. The scheme is ignored, so
 * http, https and web sockets on the same domain all count as the site's own.
 */
export function partyOf(hostOrUrl: string, startUrl: string): Party {
  return domainOf(hostOrUrl) === domainOf(startUrl) ? 'first' : 'third';
}

/** For sorting: the site's own first. */
export function partyRank(party: Party): number {
  return party === 'first' ? 0 : 1;
}

/** True when the two addresses belong to different sites. The scheme does not matter here. */
export function isOtherSite(url: string, pageUrl: string): boolean {
  return partyOf(url, pageUrl) === 'third';
}
