import { cookieDomain, setCookieKey } from '../../decode';
import { looksLikeSessionCookie, sendReason, withheldReason } from '../../knowledge';
import type { Exchange, SentCookie } from '../../model';
import { hostOf, siteOf } from '../../sites';
import type { Story } from '../../story';
import type { Finding, Rule } from '../types';

interface Group {
  name: string;
  domain: string;
  reason: string;
  /** Only "not meant for this host or path": the browser did its job, the app expected otherwise. */
  scope: boolean;
  /** The cookie's path, for "not on this path". */
  path: string;
  /** A login cookie missing from a page load or a failed request: this breaks the session. */
  breaks: boolean;
  setId?: string;
  withheldIds: string[];
  firstHost: string;
  failedHow: string;
  cameFrom?: string;
}

/** Steps that are part of a stuck loop, every round included. */
function loopStepIds(story: Story): Set<string> {
  const loop = story.loop;
  if (!loop) return new Set();
  const first = loop.firstIndex;
  const last = first + loop.length - 1;
  return new Set(
    story.steps.filter((s) => (s.index >= first && s.index <= last) || s.repeatOf).map((s) => s.id),
  );
}

/** Why a request that lacked the cookie went wrong, or '' when nothing went wrong. */
function failure(ex: Exchange, inLoop: Set<string>): string {
  const status = ex.response?.status;
  if (status === 401 || status === 403) return `answered ${status}`;
  if (inLoop.has(ex.id)) return 'sent the browser round in a loop';
  return '';
}

function cameFrom(exchanges: Exchange[], i: number, url: string): string | undefined {
  return exchanges
    .slice(0, i)
    .reverse()
    .find((e) => e.resourceType === 'Document' && siteOf(e.url) !== siteOf(url))?.url;
}

function collect(exchanges: Exchange[], story: Story): Map<string, Group> {
  const inLoop = loopStepIds(story);
  const groups = new Map<string, Group>();
  exchanges.forEach((ex, i) => {
    for (const c of ex.cookiesSent) {
      const policy = withheldReason(c);
      const reason = policy ?? c.blockedReasons[0];
      if (!reason) continue;
      const scope = !policy;
      const failedHow = failure(ex, inLoop);
      const login = looksLikeSessionCookie(c.name);
      // A cookie for another host or path matters only if the request failed without it, and
      // only for login cookies: most cookies on sibling hosts are none of this page's business.
      if (scope && (!failedHow || !login)) continue;
      // Other cookies kept back from images, scripts and background calls that worked are noise.
      const page = ex.resourceType === 'Document';
      if (!login && !failedHow && !page) continue;
      const domain = cookieDomain(c.domain, '');
      const key = `${c.name}|${domain}|${reason}`;
      const group = groups.get(key) ?? newGroup(exchanges, i, c, domain, reason, scope, failedHow);
      group.withheldIds.push(ex.id);
      group.breaks ||= login && (page || !!failedHow);
      groups.set(key, group);
    }
  });
  return groups;
}

function newGroup(
  exchanges: Exchange[],
  i: number,
  c: SentCookie,
  domain: string,
  reason: string,
  scope: boolean,
  failedHow: string,
): Group {
  const ex = exchanges[i]!;
  const setBy = exchanges.find((e) =>
    e.cookiesSet.some(
      (s) =>
        !s.blockedReasons.length &&
        setCookieKey(s.name, s.attributes['domain'], e.url) === `${c.name}|${domain}`,
    ),
  );
  return {
    name: c.name,
    domain,
    reason,
    scope,
    path: c.path,
    breaks: false,
    setId: setBy?.id,
    withheldIds: [],
    firstHost: hostOf(ex.url),
    failedHow,
    cameFrom: reason.includes('SameSite') ? cameFrom(exchanges, i, ex.url) : undefined,
  };
}

function scopeText(g: Group): string {
  return g.reason === 'NotOnPath'
    ? `${g.name} is set for the path ${g.path} only, so the browser does not send it to other addresses on ${g.firstHost}.`
    : `${g.name} belongs to ${g.domain}, so the browser does not send it to ${g.firstHost}.`;
}

function toFinding(g: Group): Finding {
  const r = sendReason(g.reason);
  const times = g.withheldIds.length === 1 ? 'once' : `${g.withheldIds.length} times`;
  const base: Pick<Finding, 'ruleId' | 'severity' | 'evidence' | 'fix' | 'stepIds' | 'priority'> = {
    ruleId: 'cookie-withheld',
    severity: g.breaks ? 'critical' : 'warning',
    evidence: `Kept back ${times}. Reason: ${r.short}.`,
    fix: r.fix,
    stepIds: [...(g.setId ? [g.setId] : []), ...g.withheldIds.slice(0, 3)],
    priority: 90,
  };
  if (g.scope) {
    return {
      ...base,
      id: `cookie-withheld:${g.name}|${g.domain}|${g.reason}`,
      title: `The ${g.name} cookie never reaches ${g.firstHost}`,
      explanation: `${scopeText(g)} ${g.firstHost} ${g.failedHow} without it. ${r.why}`,
      confidence: 'likely',
    };
  }
  return {
    ...base,
    id: `cookie-withheld:${g.name}|${g.domain}|${g.reason}`,
    title: g.setId
      ? `The ${g.name} cookie is set, but the browser does not send it back`
      : `The browser did not send the ${g.name} cookie`,
    explanation: g.cameFrom ? `${r.why} This visit came from ${hostOf(g.cameFrom)}.` : r.why,
    confidence: 'certain',
  };
}

export const cookieWithheld: Rule = {
  id: 'cookie-withheld',
  checks: 'Cookies the browser stored but did not send back',
  run({ exchanges, story }) {
    return [...collect(exchanges, story).values()].map(toFinding);
  },
};
