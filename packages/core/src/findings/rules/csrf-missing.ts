import {
  isCsrfField,
  isCsrfHeader,
  looksLikeSessionCookie,
  SIGN_IN_ANSWER_FIELDS,
} from '../../knowledge';
import { isSignInSecret } from '../../masking';
import type { Exchange, Recording, SentCookie } from '../../model';
import { hostOf, isOtherSite } from '../../sites';
import type { Story } from '../../story';
import { bodyFields } from '../carried-values';
import { stepRef } from '../step-ref';
import type { Finding, Rule } from '../types';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Requests shown per finding. */
const MAX_STEPS = 3;

type CookieRule = 'none' | 'unset';

interface Hit {
  ex: Exchange;
  cookie: SentCookie;
  sameSite: CookieRule;
}

function isSignInPost(ex: Exchange): boolean {
  return bodyFields(ex.postData).some(
    ([name]) => isSignInSecret(name) || SIGN_IN_ANSWER_FIELDS.has(name),
  );
}

function hasCsrfProof(ex: Exchange): boolean {
  return (
    Object.keys(ex.requestHeaders).some(isCsrfHeader) ||
    bodyFields(ex.postData).some(([name]) => isCsrfField(name))
  );
}

/** The SameSite rule the cookie was sent under, from the browser or its Set-Cookie line. */
function sameSiteOf(cookie: SentCookie, recording: Recording): string | undefined {
  if (cookie.sameSite) return cookie.sameSite.toLowerCase();
  for (const ex of recording.exchanges) {
    const set = ex.cookiesSet.find((c) => c.name === cookie.name && !c.blockedReasons.length);
    if (set) return set.attributes['samesite']?.toLowerCase() ?? '';
  }
  // A HAR file has no cookie details, so an unknown rule is not the same as no rule.
  return recording.source === 'har' ? undefined : '';
}

function weakCookie(ex: Exchange, recording: Recording): Hit | null {
  for (const cookie of ex.cookiesSent) {
    if (cookie.blockedReasons.length || !looksLikeSessionCookie(cookie.name, cookie.value))
      continue;
    const rule = sameSiteOf(cookie, recording);
    if (rule === 'none') return { ex, cookie, sameSite: 'none' };
    if (rule === '') return { ex, cookie, sameSite: 'unset' };
  }
  return null;
}

function check(ex: Exchange, recording: Recording): Hit | null {
  if (!STATE_CHANGING.has(ex.method) || isOtherSite(ex.url, recording.startUrl)) return null;
  // A request with its own Authorization header is not signed in by a cookie alone.
  if (ex.requestHeaders['authorization'] || isSignInPost(ex) || hasCsrfProof(ex)) return null;
  return weakCookie(ex, recording);
}

const RULE_WORDS: Record<CookieRule, string> = {
  none: 'is marked SameSite=None, so the browser sends it with requests that other sites start',
  unset:
    'has no SameSite attribute. Chrome then treats it as Lax, which blocks most of these requests from other sites, but some browsers do not',
};

function finding(host: string, hits: Hit[], story: Story, exchanges: Exchange[]): Finding {
  const { cookie, sameSite } = hits[0]!;
  const steps = hits.slice(0, MAX_STEPS).map((h) => stepRef(story, exchanges, h.ex.id));
  return {
    id: `csrf-missing:${host}`,
    ruleId: 'csrf-missing',
    severity: 'warning',
    title: `Requests that change data on ${host} likely have no CSRF protection`,
    explanation: `These requests are signed in only by the ${cookie.name} cookie and carry no CSRF token (cross-site request forgery: another site makes your browser send a request you did not mean to). The cookie ${RULE_WORDS[sameSite]}. A page on another site could likely make the request in the person’s name. The server may still check the Origin header, which this recording cannot show.`,
    evidence: `${hits.length === 1 ? 'One request' : `${hits.length} requests`} to ${host} (${steps.join(', ')}) sent the ${cookie.name} cookie with no CSRF header (such as X-CSRF-Token) and no CSRF field in the body.`,
    fix: 'Set the session cookie to SameSite=Lax or Strict, and add a CSRF token to every request that changes data (or require a custom header and check the Origin header on the server).',
    stepIds: hits.slice(0, MAX_STEPS).map((h) => h.ex.id),
    confidence: 'likely',
    priority: 14,
  };
}

export const csrfMissing: Rule = {
  id: 'csrf-missing',
  checks: 'Requests that change data, signed in by a cookie, with no CSRF protection',
  run({ recording, story, exchanges }) {
    const byHost = new Map<string, Hit[]>();
    for (const ex of exchanges) {
      const hit = check(ex, recording);
      if (hit) byHost.set(hostOf(ex.url), [...(byHost.get(hostOf(ex.url)) ?? []), hit]);
    }
    return [...byHost.entries()].map(([host, hits]) => finding(host, hits, story, exchanges));
  },
};
