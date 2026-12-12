import { isTrackerHost } from '../../knowledge';
import type { Exchange } from '../../model';
import { hostnameOf, hostOf, isOtherSite } from '../../sites';
import type { Story } from '../../story';
import { carriedValues, type Carried, type Place } from '../carried-values';
import { isStranger, knownSecrets, MIN_SECRET_LENGTH, type KnownSecret } from '../known-secrets';
import { nameList } from '../session-cookies';
import { stepRef } from '../step-ref';
import type { Finding, Rule } from '../types';

const PLACE_WORDS: Record<Place, string> = {
  address: 'in its address',
  referer: 'in its Referer header',
  body: 'in its body',
  header: 'in a header',
};
/** Evidence lines shown per finding. */
const MAX_LINES = 3;

interface Hit {
  secret: KnownSecret;
  ex: Exchange;
  place: Place;
}

function carries(c: Carried, secret: string): boolean {
  return c.value === secret || (secret.length >= MIN_SECRET_LENGTH && c.value.includes(secret));
}

/**
 * A bearer token in the Authorization header is how an API is meant to receive it. Only an
 * analytics host getting one there is a leak.
 */
function isIntendedUse(c: Carried, ex: Exchange): boolean {
  return c.place === 'header' && c.name === 'authorization' && !isTrackerHost(hostnameOf(ex.url));
}

function hitsIn(ex: Exchange, secrets: KnownSecret[]): Hit[] {
  const values = carriedValues(ex).filter((c) => !isIntendedUse(c, ex));
  const hits: Hit[] = [];
  for (const secret of secrets) {
    if (secret.exchangeId === ex.id || secret.at > ex.startedAt || !isStranger(secret, ex.url)) {
      continue;
    }
    const found = values.find((c) => carries(c, secret.value));
    if (found) hits.push({ secret, ex, place: found.place });
  }
  return hits;
}

function secretLabel(s: KnownSecret): string {
  if (s.kind === 'cookie') return `The ${s.name} cookie`;
  return s.kind === 'jwt' ? `The ${s.name} token (a JWT)` : `The ${s.name} value`;
}

function evidenceLine(hit: Hit, story: Story, exchanges: Exchange[]): string {
  const { secret, ex, place } = hit;
  const from = secret.exchangeId ? stepRef(story, exchanges, secret.exchangeId) : 'browser storage';
  const to = stepRef(story, exchanges, ex.id);
  return `${secretLabel(secret)} from ${from} reached ${hostOf(ex.url)} ${PLACE_WORDS[place]} (${to}).`;
}

function finding(host: string, hits: Hit[], story: Story, exchanges: Exchange[]): Finding {
  const names = nameList([...new Set(hits.map((h) => h.secret.name))]);
  const one = new Set(hits.map((h) => h.secret.value)).size === 1;
  const it = one ? 'it' : 'them';
  const viaReferer = hits.some((h) => h.place === 'referer')
    ? ' The Referer header tells a site which page the call came from; when it holds the full page address, any token in that address goes along.'
    : '';
  const onlyCodes = hits.every((h) => h.secret.name.toLowerCase() === 'code');
  // A masked copy keeps a 4-character tag of each value: two values can share one by chance.
  const masked = hits.some((h) => h.secret.value.includes('\u2022'));
  return {
    id: `token-leak:${host}`,
    ruleId: 'token-leak',
    severity: 'warning',
    title: `A login secret reached another site: ${host}`,
    explanation: `${one ? 'The secret' : 'The secrets'} ${names} ${one ? 'was' : 'were'} sent to ${host}, a site that did not issue ${it}. Whoever runs that site, and its logs, can now read ${it}, and may use ${it} to act as the signed-in person.${viaReferer}`,
    evidence: hits
      .slice(0, MAX_LINES)
      .map((h) => evidenceLine(h, story, exchanges))
      .join(' '),
    fix: 'Keep tokens out of page addresses (use a header or a POST body), set Referrer-Policy: strict-origin-when-cross-origin or stricter, and never pass session values to analytics or other outside scripts.',
    stepIds: [...new Set(hits.map((h) => h.ex.id))].slice(0, MAX_LINES),
    // A one-time sign-in code is often already used up when it leaks.
    confidence: onlyCodes || masked ? 'likely' : 'certain',
    priority: 28,
  };
}

export const tokenLeak: Rule = {
  id: 'token-leak',
  checks: 'Tokens and session cookies that reached another site',
  run({ recording, story, exchanges }) {
    const secrets = knownSecrets(recording);
    if (!secrets.length) return [];
    const byHost = new Map<string, Hit[]>();
    for (const ex of exchanges) {
      if (!isOtherSite(ex.url, recording.startUrl)) continue;
      const hits = hitsIn(ex, secrets);
      if (hits.length) byHost.set(hostOf(ex.url), [...(byHost.get(hostOf(ex.url)) ?? []), ...hits]);
    }
    return [...byHost.entries()].map(([host, hits]) =>
      finding(host, dedupe(hits), story, exchanges),
    );
  },
};

/** One line per secret and place: the same cookie in fifty analytics calls is one fact. */
function dedupe(hits: Hit[]): Hit[] {
  const seen = new Set<string>();
  return hits.filter((h) => {
    const key = `${h.secret.value}|${h.place}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
