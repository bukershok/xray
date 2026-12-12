import { corsReason } from '../../knowledge';
import type { Exchange } from '../../model';
import { hostOf, originOf } from '../../sites';
import { isOtherSite } from '../../sites';
import { looksLikeTrackerCall } from '../tracker-calls';
import type { Finding, Rule } from '../types';

/** A blocked call the page needs: the most likely reason the page broke. */
const NEEDED_PRIORITY = 85;
/** A blocked tracker call: worth knowing, but rarely why a page broke. */
const TRACKER_PRIORITY = 10;

/** The origin of the page that made the call: its initiator, else the last page loaded. */
function pageOriginOf(exchanges: Exchange[], i: number, ex: Exchange): string {
  const page = exchanges
    .slice(0, i)
    .reverse()
    .find((e) => e.resourceType === 'Document');
  return originOf(ex.initiatorUrl ?? page?.url ?? ex.url);
}

/** A call to another site that looks like a tracker, not an API the page needs. */
function isTrackerCall(ex: Exchange, pageOrigin: string): boolean {
  return isOtherSite(ex.url, pageOrigin) && looksLikeTrackerCall(ex);
}

function blockedFinding(ex: Exchange, code: string, pageOrigin: string, tracker: boolean): Finding {
  const r = corsReason(code, pageOrigin);
  // Tracker calls get their own id, so a blocked pixel never hides a blocked API call.
  const key = `${code}|${originOf(ex.url)}${tracker ? '|tracker' : ''}`;
  const host = hostOf(ex.url);
  return {
    id: `cors-blocked:${key}`,
    ruleId: 'cors-blocked',
    severity: tracker ? 'warning' : 'critical',
    title: tracker
      ? `A tracker call to ${host} was blocked by CORS`
      : `A call to ${host} was blocked by CORS`,
    explanation: tracker
      ? `The page at ${pageOrigin} called ${host}, another site. This is likely a tracker or analytics call; the page likely does not need its answer. ${r.why}`
      : `The page at ${pageOrigin} called ${host}. ${r.why}`,
    evidence: `${ex.method} ${ex.url} — ${code}.`,
    fix: tracker
      ? `Nothing to fix if the page works. If you own ${host} and need the answer: ${r.fix}`
      : r.fix,
    stepIds: [ex.id],
    confidence: tracker ? 'likely' : 'certain',
    priority: tracker ? TRACKER_PRIORITY : NEEDED_PRIORITY,
  };
}

export const corsBlocked: Rule = {
  id: 'cors-blocked',
  checks: 'Background calls blocked by the browser’s cross-origin rules (CORS)',
  run({ exchanges }) {
    const out: Finding[] = [];
    const seen = new Set<string>();
    exchanges.forEach((ex, i) => {
      const code = ex.failure?.corsError;
      if (!code) return;
      const pageOrigin = pageOriginOf(exchanges, i, ex);
      const finding = blockedFinding(ex, code, pageOrigin, isTrackerCall(ex, pageOrigin));
      if (seen.has(finding.id)) return;
      seen.add(finding.id);
      out.push(finding);
    });
    return out;
  },
};
