import type { Exchange } from '../../model';
import { hostOf } from '../../sites';
import { isDocument } from '../../story';
import { isLocalOrIp, isOtherSite } from '../../sites';
import type { Finding, Rule } from '../types';

const HSTS_HEADER = 'strict-transport-security';

/** https pages of the start page's own site, grouped by host. */
function ownHttpsPages(exchanges: Exchange[], startUrl: string): Map<string, Exchange[]> {
  const byHost = new Map<string, Exchange[]>();
  for (const ex of exchanges) {
    if (!isDocument(ex) || !ex.response || !ex.url.startsWith('https:')) continue;
    if (isLocalOrIp(ex.url) || isOtherSite(ex.url, startUrl)) continue;
    const host = hostOf(ex.url);
    byHost.set(host, [...(byHost.get(host) ?? []), ex]);
  }
  return byHost;
}

function finding(host: string, pages: Exchange[]): Finding {
  return {
    id: `missing-hsts:${host}`,
    ruleId: 'missing-hsts',
    severity: 'warning',
    title: `${host} does not tell the browser to always use https`,
    explanation:
      'The site has no Strict-Transport-Security (HSTS) header. Without it, the browser may still try plain http first, for example when someone types the address, and an attacker on the network can catch that first request. Sites on the browser’s built-in HSTS list are protected anyway.',
    evidence: `${pages.length === 1 ? 'The page' : `${pages.length} pages`} loaded from ${host} had no Strict-Transport-Security header.`,
    fix: 'Return Strict-Transport-Security: max-age=31536000; includeSubDomains on every https response.',
    stepIds: pages.slice(0, 3).map((ex) => ex.id),
    confidence: 'certain',
    priority: 15,
  };
}

export const missingHsts: Rule = {
  id: 'missing-hsts',
  checks: 'https pages of the site without Strict-Transport-Security (HSTS)',
  run({ recording, exchanges }) {
    const out: Finding[] = [];
    for (const [host, pages] of ownHttpsPages(exchanges, recording.startUrl)) {
      if (pages.some((ex) => ex.response?.headers[HSTS_HEADER] !== undefined)) continue;
      out.push(finding(host, pages));
    }
    return out;
  },
};
