import { looksLikeSessionCookie, storeReason } from '../../knowledge';
import { hostOf } from '../../sites';
import type { Finding, Rule } from '../types';

export const cookieRejected: Rule = {
  id: 'cookie-rejected',
  checks: 'Cookies the browser refused to store',
  run({ exchanges }) {
    const seen = new Set<string>();
    const out: Finding[] = [];
    for (const ex of exchanges) {
      for (const c of ex.cookiesSet) {
        const reason = c.blockedReasons[0];
        const key = `${c.name}|${reason}`;
        if (!reason || seen.has(key)) continue;
        seen.add(key);
        const r = storeReason(reason);
        out.push({
          id: `cookie-rejected:${key}`,
          ruleId: 'cookie-rejected',
          severity: looksLikeSessionCookie(c.name) ? 'critical' : 'warning',
          title: `The browser refused to store the ${c.name} cookie`,
          explanation: r.why,
          evidence: `Set by ${hostOf(ex.url)}. Reason: ${reason}.`,
          fix: r.fix,
          stepIds: [ex.id],
          confidence: 'certain',
          priority: 80,
        });
      }
    }
    return out;
  },
};
