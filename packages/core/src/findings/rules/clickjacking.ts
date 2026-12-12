import type { Exchange } from '../../model';
import { hostOf, isOtherSite } from '../../sites';
import type { Finding, Rule } from '../types';

const OK_MIN = 200;
const OK_MAX = 299;
/** Pages shown per finding. */
const MAX_STEPS = 3;

/** A page of the site's own that the browser showed: an HTML document that loaded fine. */
function isOwnPage(ex: Exchange, startUrl: string): boolean {
  const status = ex.response?.status ?? 0;
  const type = ex.response?.mimeType ?? ex.response?.headers['content-type'] ?? '';
  return (
    ex.resourceType === 'Document' &&
    status >= OK_MIN &&
    status <= OK_MAX &&
    /html/i.test(type) &&
    !isOtherSite(ex.url, startUrl)
  );
}

// The same test as the Headers part of the Security tab (security/headers.ts).
function canBeFramed(ex: Exchange): boolean {
  const headers = ex.response?.headers ?? {};
  const csp = headers['content-security-policy'] ?? '';
  return !headers['x-frame-options'] && !/frame-ancestors/i.test(csp);
}

function finding(host: string, pages: Exchange[]): Finding {
  return {
    id: `clickjacking:${host}`,
    ruleId: 'clickjacking',
    severity: 'warning',
    title: `Pages of ${host} can be shown inside another site`,
    explanation:
      'The pages do not say who may show them in a frame. Another site can load them in a hidden frame and trick a person into clicking buttons on them, for example "Delete account". This is called clickjacking.',
    evidence: `${pages.length === 1 ? 'The page' : `${pages.length} pages`} loaded from ${host} had neither an X-Frame-Options header nor a Content-Security-Policy with frame-ancestors.`,
    fix: "Return Content-Security-Policy: frame-ancestors 'self' (or X-Frame-Options: DENY) on every page.",
    stepIds: pages.slice(0, MAX_STEPS).map((ex) => ex.id),
    confidence: 'certain',
    priority: 10,
  };
}

export const clickjacking: Rule = {
  id: 'clickjacking',
  checks: 'Pages of the site that other sites can show in a frame (clickjacking)',
  run({ recording, exchanges }) {
    const byHost = new Map<string, Exchange[]>();
    for (const ex of exchanges) {
      if (!isOwnPage(ex, recording.startUrl) || !canBeFramed(ex)) continue;
      byHost.set(hostOf(ex.url), [...(byHost.get(hostOf(ex.url)) ?? []), ex]);
    }
    return [...byHost.entries()].map(([host, pages]) => finding(host, pages));
  },
};
