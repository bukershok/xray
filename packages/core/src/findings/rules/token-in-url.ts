import { looksLikeJwt } from '../../decode';
import { TOKEN_PARAMS } from '../../knowledge';
import { hostOf, searchParamsOf } from '../../sites';
import { isDocument } from '../../story';
import type { Exchange } from '../../model';
import type { Finding, Rule } from '../types';

const CLEAR_TOKEN_NAMES = new Set([
  'access_token',
  'id_token',
  'refresh_token',
  'jwt',
  'password',
  'client_secret',
]);

/** Token parameter names, each with the requests that carried it in their address. */
function tokenParams(exchanges: Exchange[]): Map<string, string[]> {
  const hits = new Map<string, string[]>();
  for (const ex of exchanges) {
    for (const [name, value] of searchParamsOf(ex.url)) {
      if (TOKEN_PARAMS.has(name.toLowerCase()) || looksLikeJwt(value)) {
        hits.set(name, [...(hits.get(name) ?? []), ex.id]);
      }
    }
  }
  return hits;
}

export const tokenInUrl: Rule = {
  id: 'token-in-url',
  checks: 'Tokens in web addresses',
  run({ exchanges }) {
    const hits = tokenParams(exchanges);
    if (hits.size === 0) {
      if (!exchanges.some(isDocument)) return [];
      return [
        {
          id: 'token-in-url:none',
          ruleId: 'token-in-url',
          severity: 'pass',
          title: 'No tokens in web addresses',
          explanation: 'No address in this session carried a token or password.',
          evidence: 'Checked every request address.',
          stepIds: [],
          confidence: 'certain',
          priority: 0,
        },
      ];
    }
    return [...hits.entries()].map(([name, ids]): Finding => {
      const ex = exchanges.find((e) => e.id === ids[0]);
      const jwt = !!ex && looksLikeJwt(searchParamsOf(ex.url).get(name) ?? '');
      return {
        id: `token-in-url:${name}`,
        ruleId: 'token-in-url',
        severity: 'warning',
        title: `A token is sent in the address (${name})`,
        explanation:
          'Addresses are saved in browser history and server logs, and can leak to other sites. Anyone who reads them can use the token.',
        evidence: `${ids.length === 1 ? 'One request' : `${ids.length} requests`} to ${ex ? hostOf(ex.url) : 'this site'} carried ${name} in the address.`,
        fix: 'Send the token in a header or a POST body. For logins, use the authorization code flow.',
        stepIds: ids.slice(0, 3),
        // Names like key or auth are also used for public values, such as a browser API key.
        confidence: CLEAR_TOKEN_NAMES.has(name.toLowerCase()) || jwt ? 'certain' : 'likely',
        priority: 30,
      };
    });
  },
};
