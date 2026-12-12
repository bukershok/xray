import type { Exchange } from '../model';
import { OTHER_TYPE } from './resource-type';

function withoutFragment(url: string): string {
  const hash = url.indexOf('#');
  return hash < 0 ? url : url.slice(0, hash);
}

/** Exchange positions by address, in time order, to find the request a redirect led to. */
function indexByUrl(exchanges: readonly Exchange[]): Map<string, number[]> {
  const byUrl = new Map<string, number[]>();
  exchanges.forEach((ex, i) => {
    const key = withoutFragment(ex.url);
    byUrl.set(key, [...(byUrl.get(key) ?? []), i]);
  });
  return byUrl;
}

/** Every hop of a chain shares the type of the request; a bare 3xx hop has no type of its own. */
function shareChainType(exchanges: Exchange[]): void {
  const typeOf = new Map<string, string>();
  for (const ex of exchanges) {
    if (ex.resourceType !== OTHER_TYPE && !typeOf.has(ex.requestId))
      typeOf.set(ex.requestId, ex.resourceType);
  }
  for (const ex of exchanges) {
    if (ex.resourceType === OTHER_TYPE) ex.resourceType = typeOf.get(ex.requestId) ?? OTHER_TYPE;
  }
}

/**
 * A HAR file lists each redirect hop as its own entry. This joins them the way a browser recording
 * does: one request id, hop 0, 1, 2... The next hop is the first later request to the address the
 * redirect named. Exchanges must be in time order; they are changed in place.
 */
export function joinRedirects(exchanges: Exchange[]): void {
  const byUrl = indexByUrl(exchanges);
  const claimed = new Set<number>();
  exchanges.forEach((ex, i) => {
    if (!ex.redirectTo) return;
    const next = byUrl.get(withoutFragment(ex.redirectTo))?.find((j) => j > i && !claimed.has(j));
    const hop = next === undefined ? undefined : exchanges[next];
    if (next === undefined || !hop) return;
    claimed.add(next);
    hop.requestId = ex.requestId;
    hop.hop = ex.hop + 1;
    hop.id = `${hop.requestId}:${hop.hop}`;
    // The browser keeps the first hop's initiator for the whole chain.
    hop.initiatorType = ex.initiatorType;
    hop.initiatorUrl = ex.initiatorUrl;
  });
  shareChainType(exchanges);
}
