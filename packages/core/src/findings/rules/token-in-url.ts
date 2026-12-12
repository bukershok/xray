import { looksLikeJwt } from '../../decode';
import { isPublicKeyParam, isTrackerHost, TOKEN_PARAMS } from '../../knowledge';
import { hostnameOf, hostOf, searchParamsOf } from '../../sites';
import { isDocument } from '../../story';
import type { Exchange } from '../../model';
import { isOtherSite } from '../../sites';
import type { Finding, Rule } from '../types';

const CLEAR_TOKEN_NAMES = new Set([
  'access_token',
  'id_token',
  'refresh_token',
  'jwt',
  'password',
  'client_secret',
]);

interface Hit {
  name: string;
  /** A key-like name sent to another site's analytics or telemetry host, not a real token. */
  publicKey: boolean;
  ids: string[];
}

function isPublicKey(name: string, value: string, url: string, startUrl: string): boolean {
  return (
    isPublicKeyParam(name) &&
    !looksLikeJwt(value) &&
    isOtherSite(url, startUrl) &&
    isTrackerHost(hostnameOf(url))
  );
}

/** Token parameters, each with the requests that carried it in their address. */
function tokenParams(exchanges: Exchange[], startUrl: string): Hit[] {
  const hits = new Map<string, Hit>();
  for (const ex of exchanges) {
    for (const [name, value] of searchParamsOf(ex.url)) {
      if (!TOKEN_PARAMS.has(name.toLowerCase()) && !looksLikeJwt(value)) continue;
      const publicKey = isPublicKey(name, value, ex.url, startUrl);
      const key = `${name}|${publicKey}`;
      const hit = hits.get(key) ?? { name, publicKey, ids: [] };
      hit.ids.push(ex.id);
      hits.set(key, hit);
    }
  }
  return [...hits.values()];
}

const NONE_FOUND: Finding = {
  id: 'token-in-url:none',
  ruleId: 'token-in-url',
  severity: 'pass',
  title: 'No tokens in web addresses',
  explanation: 'No address in this session carried a token or password.',
  evidence: 'Checked every request address.',
  stepIds: [],
  confidence: 'certain',
  priority: 0,
};

function requestsTo(hit: Hit, ex: Exchange | undefined): string {
  const count = hit.ids.length === 1 ? 'One request' : `${hit.ids.length} requests`;
  return `${count} to ${ex ? hostOf(ex.url) : 'this site'} carried ${hit.name} in the address.`;
}

// Reported as passed: the check looked at it and found a key that is meant to be public.
function publicKeyFinding(hit: Hit, ex: Exchange | undefined): Finding {
  return {
    id: `token-in-url:public:${hit.name}`,
    ruleId: 'token-in-url',
    severity: 'pass',
    title: `The ${hit.name} in the address is likely a public key for an analytics service`,
    explanation:
      'Analytics and telemetry services put a public key in the address to say which account the data belongs to. It is not a password or a login token.',
    evidence: requestsTo(hit, ex),
    stepIds: hit.ids.slice(0, 3),
    confidence: 'likely',
    priority: 0,
  };
}

function tokenFinding(hit: Hit, ex: Exchange | undefined): Finding {
  const jwt = !!ex && looksLikeJwt(searchParamsOf(ex.url).get(hit.name) ?? '');
  return {
    id: `token-in-url:${hit.name}`,
    ruleId: 'token-in-url',
    severity: 'warning',
    title: `A token is sent in the address (${hit.name})`,
    explanation:
      'Addresses are saved in browser history and server logs, and can leak to other sites. Anyone who reads them can use the token.',
    evidence: requestsTo(hit, ex),
    fix: 'Send the token in a header or a POST body. For logins, use the authorization code flow.',
    stepIds: hit.ids.slice(0, 3),
    // Names like key or auth are also used for public values, such as a browser API key.
    confidence: CLEAR_TOKEN_NAMES.has(hit.name.toLowerCase()) || jwt ? 'certain' : 'likely',
    priority: 30,
  };
}

export const tokenInUrl: Rule = {
  id: 'token-in-url',
  checks: 'Tokens in web addresses',
  run({ recording, exchanges }) {
    const hits = tokenParams(exchanges, recording.startUrl);
    if (hits.length === 0) return exchanges.some(isDocument) ? [NONE_FOUND] : [];
    return hits.map((hit) => {
      const ex = exchanges.find((e) => e.id === hit.ids[0]);
      return hit.publicKey ? publicKeyFinding(hit, ex) : tokenFinding(hit, ex);
    });
  },
};
