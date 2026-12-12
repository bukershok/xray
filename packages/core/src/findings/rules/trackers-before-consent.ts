import { isConsentBannerHost, isConsentCookie, isTrackerHost } from '../../knowledge';
import type { Exchange, SentCookie } from '../../model';
import { hostnameOf, hostOf, isOtherSite, searchParamsOf } from '../../sites';
import type { Story } from '../../story';
import { stepRef } from '../step-ref';
import type { Finding, Rule } from '../types';

/** Loading a tool's code sends no visitor data yet; consent tools often let it load and wait. */
const LIBRARY_TYPES = new Set(['Script', 'Stylesheet', 'Font']);
/** Google consent mode: gcs=G100 says ads and analytics storage are both refused. */
const CONSENT_REFUSED_SIGNAL = 'G100';
/** Requests shown per finding. */
const MAX_STEPS = 3;

/** The moment by which no consent choice had been made yet, and the cookie that later showed it. */
interface Decision {
  before: number;
  cookie: string;
  exchangeId: string;
}

function sendsTrackingData(ex: Exchange, startUrl: string): boolean {
  return (
    isTrackerHost(hostnameOf(ex.url)) &&
    isOtherSite(ex.url, startUrl) &&
    !LIBRARY_TYPES.has(ex.resourceType) &&
    searchParamsOf(ex.url).get('gcs') !== CONSENT_REFUSED_SIGNAL
  );
}

function sentConsent(c: SentCookie): boolean {
  return !c.blockedReasons.length && isConsentCookie(c.name);
}

function consentSet(exchanges: Exchange[]): Decision | null {
  for (const ex of exchanges) {
    const c = ex.cookiesSet.find((k) => !k.blockedReasons.length && isConsentCookie(k.name));
    if (c) return { before: ex.startedAt, cookie: c.name, exchangeId: ex.id };
  }
  return null;
}

/**
 * A consent cookie written by a script shows up only in a later request. The choice was made
 * before that request, so only the last request to the same host without the cookie is a moment
 * we know had no choice yet.
 */
function consentSent(exchanges: Exchange[]): Decision | null {
  const at = exchanges.findIndex((ex) => ex.cookiesSent.some(sentConsent));
  const first = exchanges[at];
  if (!first) return null;
  const cookie = first.cookiesSent.find(sentConsent)!.name;
  const host = hostOf(first.url);
  const without = exchanges
    .slice(0, at)
    .filter((ex) => hostOf(ex.url) === host)
    .at(-1);
  return without ? { before: without.startedAt, cookie, exchangeId: first.id } : null;
}

function decisionOf(exchanges: Exchange[]): Decision | 'none' | null {
  const set = consentSet(exchanges);
  const sent = consentSent(exchanges);
  if (set && sent) return set.before <= sent.before ? set : sent;
  if (set || sent) return set ?? sent;
  // A consent cookie was seen, but no moment before it is known: nothing to report.
  return exchanges.some((ex) => ex.cookiesSent.some(sentConsent)) ? null : 'none';
}

function summary(calls: Exchange[]): string {
  const hosts = [...new Set(calls.map((ex) => hostOf(ex.url)))];
  const count = calls.length === 1 ? 'One call' : `${calls.length} calls`;
  return `${count} to ${hosts.join(', ')}`;
}

function finding(
  calls: Exchange[],
  decision: Decision | null,
  story: Story,
  exchanges: Exchange[],
): Finding {
  const first = stepRef(story, exchanges, calls[0]!.id);
  const evidence = decision
    ? `${summary(calls)} ran before the consent cookie ${decision.cookie} appeared (${stepRef(story, exchanges, decision.exchangeId)}). The first was ${first}.`
    : `The page loaded a consent banner, but no consent cookie appeared in the whole recording. ${summary(calls)} ran anyway, the first at ${first}.`;
  return {
    id: 'trackers-before-consent',
    ruleId: 'trackers-before-consent',
    severity: 'warning',
    title: 'Trackers likely ran before the visitor chose cookie settings',
    explanation:
      'The site shows a cookie consent banner, but analytics or ads services received data before the visitor made a choice. Privacy laws such as GDPR and ePrivacy require consent first for most tracking.',
    evidence,
    fix: 'Load analytics and ads tags only after consent, through the consent tool (for example with blocking mode or Google consent mode set to "denied" by default).',
    stepIds: calls.slice(0, MAX_STEPS).map((ex) => ex.id),
    confidence: 'likely',
    priority: 12,
  };
}

export const trackersBeforeConsent: Rule = {
  id: 'trackers-before-consent',
  checks: 'Analytics and ads calls made before the visitor chose cookie settings',
  run({ recording, story, exchanges }) {
    const ordered = [...exchanges].sort((a, b) => a.startedAt - b.startedAt);
    const decision = decisionOf(ordered);
    if (decision === null) return [];
    const banner = ordered.some((ex) => isConsentBannerHost(hostnameOf(ex.url)));
    // With no banner and no consent cookie, we cannot tell whether the site needs consent at all.
    if (decision === 'none' && !banner) return [];
    const calls = ordered.filter(
      (ex) =>
        sendsTrackingData(ex, recording.startUrl) &&
        (decision === 'none' || ex.startedAt < decision.before),
    );
    if (!calls.length) return [];
    return [finding(calls, decision === 'none' ? null : decision, story, exchanges)];
  },
};
