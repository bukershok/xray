import { displayPath } from '../masking';
import type { Exchange } from '../model';
import { hostnameOf, pathOf } from '../sites';
import { VENDORS, type VendorFingerprint, type VendorSignal } from './vendors';
import type { SignInVendor } from './types';

export interface VendorHit extends SignInVendor {
  hosts: string[];
  exchangeIds: Set<string>;
}

function cookieNames(ex: Exchange): string[] {
  return [...ex.cookiesSent.map((c) => c.name), ...ex.cookiesSet.map((c) => c.name)];
}

/** What matched, in words, or null. Only names are quoted, never cookie values. */
function evidence(signal: VendorSignal, ex: Exchange): string | null {
  const host = hostnameOf(ex.url);
  if (signal.host && !signal.host.test(host)) return null;
  if (signal.path && !signal.path.test(pathOf(ex.url))) return null;
  const cookie = signal.cookie ? cookieNames(ex).find((n) => signal.cookie!.test(n)) : undefined;
  if (signal.cookie && !cookie) return null;
  const parts = [
    signal.host ? `host ${host}` : '',
    signal.path ? `path ${displayPath(ex.url)}` : '',
    cookie ? `cookie ${cookie}` : '',
  ].filter(Boolean);
  // Without a host the clue is a path or cookie name on a custom domain: a strong hint, not proof.
  return signal.host ? parts.join(', ') : `likely: ${parts.join(', ')}`;
}

function match(vendor: VendorFingerprint, ex: Exchange): string | null {
  for (const signal of vendor.signals) {
    const found = evidence(signal, ex);
    if (found) return found;
  }
  return null;
}

/** Every login vendor seen in the session, in the order they first appeared. */
export function scanVendors(exchanges: Exchange[]): VendorHit[] {
  const hits = new Map<string, VendorHit>();
  for (const ex of exchanges) {
    for (const vendor of VENDORS) {
      const found = match(vendor, ex);
      if (!found) continue;
      const hit = hits.get(vendor.id) ?? {
        id: vendor.id,
        name: vendor.name,
        evidence: found,
        hosts: [],
        exchangeIds: new Set<string>(),
      };
      const host = hostnameOf(ex.url);
      if (!hit.hosts.includes(host)) hit.hosts.push(host);
      hit.exchangeIds.add(ex.id);
      hits.set(vendor.id, hit);
    }
  }
  return [...hits.values()];
}
