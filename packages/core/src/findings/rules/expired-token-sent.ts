import { bearerJwt, decodeJwt, jwtExpiry } from '../../decode';
import { hostOf } from '../../sites';
import { formatUtc } from '../../time';
import type { Finding, Rule } from '../types';

function ago(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 120) return `${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`;
}

export const expiredTokenSent: Rule = {
  id: 'expired-token-sent',
  checks: 'Expired tokens sent to an API',
  run({ exchanges }) {
    const out: Finding[] = [];
    const seen = new Set<string>();
    for (const ex of exchanges) {
      const token = bearerJwt(ex.requestHeaders['authorization']);
      const decoded = token ? decodeJwt(token) : null;
      const exp = decoded ? jwtExpiry(decoded) : null;
      if (exp === null || exp >= ex.startedAt) continue;
      const host = hostOf(ex.url);
      if (seen.has(host)) continue;
      seen.add(host);
      const status = ex.response?.status;
      out.push({
        id: `expired-token-sent:${host}`,
        ruleId: 'expired-token-sent',
        severity: 'critical',
        title: `The page sends an expired token to ${host}`,
        explanation: `The token expired ${ago(ex.startedAt - exp)} before this request${status ? `, and the server answered ${status}` : ''}.`,
        evidence: `The exp claim says it ends ${formatUtc(exp)}. The request was sent ${formatUtc(ex.startedAt)}.`,
        fix: 'Renew the token before it expires, for example with a refresh token. If it looks new, check the computer clock.',
        stepIds: [ex.id],
        confidence: 'certain',
        priority: 88,
      });
    }
    return out;
  },
};
