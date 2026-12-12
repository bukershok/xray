import { REDIRECT_PARAMS } from '../../knowledge';
import type { Exchange } from '../../model';
import { hostOf, isOtherSite, pathOf, searchParamsOf } from '../../sites';
import type { Story } from '../../story';
import { stepRef } from '../step-ref';
import type { Finding, Rule } from '../types';

interface Hit {
  ex: Exchange;
  param: string;
  target: string;
}

function resolve(value: string, base: string): string | null {
  try {
    return new URL(value.trim(), base).toString();
  } catch {
    return null;
  }
}

/** An absolute web address, or one that starts with // (the browser adds the scheme). */
function absoluteTarget(value: string, base: string): string | null {
  return /^(https?:)?\/\//i.test(value.trim()) ? resolve(value, base) : null;
}

function sameAddress(a: string, b: string): boolean {
  return hostOf(a) === hostOf(b) && pathOf(a) === pathOf(b);
}

/**
 * A site that took part in the session before this request: the app, its login provider, or a
 * provider in between. Sending the browser back to one of them is how sign-in works.
 */
function seenBefore(target: string, exchanges: Exchange[], before: Exchange): boolean {
  return exchanges.some((e) => e.startedAt < before.startedAt && !isOtherSite(e.url, target));
}

function check(ex: Exchange, exchanges: Exchange[], startUrl: string): Hit | null {
  if (!ex.redirectTo) return null;
  for (const [param, value] of searchParamsOf(ex.url)) {
    if (!REDIRECT_PARAMS.has(param.toLowerCase())) continue;
    const target = absoluteTarget(value, ex.url);
    if (!target || !isOtherSite(target, ex.url) || !isOtherSite(target, startUrl)) continue;
    const redirect = resolve(ex.redirectTo, ex.url);
    if (!redirect || !sameAddress(redirect, target) || seenBefore(target, exchanges, ex)) continue;
    return { ex, param, target };
  }
  return null;
}

function finding({ ex, param, target }: Hit, story: Story, exchanges: Exchange[]): Finding {
  const host = hostOf(ex.url);
  const path = pathOf(ex.url);
  return {
    id: `open-redirect-likely:${host}${path}:${param}`,
    ruleId: 'open-redirect-likely',
    severity: 'warning',
    title: `${host}${path} likely sends visitors to any site named in ${param}`,
    explanation: `The ${param} parameter held an address on another site, ${hostOf(target)}, and the server redirected the browser there. If the server accepts any site, it is an open redirect: an attacker can send a link that starts on your trusted address and ends on their own page, for example a fake sign-in page. To confirm by hand, open ${host}${path} with ${param} set to https://example.com and see if the browser lands on example.com.`,
    evidence: `The request to ${host}${path} (${stepRef(story, exchanges, ex.id)}) had ${param} set to an address on ${hostOf(target)}, and the answer redirected there.`,
    fix: `Only redirect to your own addresses: accept a path that starts with a single /, or check ${param} against a list of allowed hosts. For OAuth, register the exact redirect_uri values with the provider.`,
    stepIds: [ex.id],
    confidence: 'likely',
    priority: 18,
  };
}

export const openRedirect: Rule = {
  id: 'open-redirect-likely',
  checks: 'Redirect parameters that send visitors to another site',
  run({ recording, story, exchanges }) {
    return exchanges
      .map((ex) => check(ex, exchanges, recording.startUrl))
      .filter((hit): hit is Hit => hit !== null)
      .map((hit) => finding(hit, story, exchanges));
  },
};
