import { corsReason } from '../../knowledge';
import { hostOf, originOf } from '../../sites';
import type { Finding, Rule } from '../types';

export const corsBlocked: Rule = {
  id: 'cors-blocked',
  checks: 'Background calls blocked by the browser’s cross-origin rules (CORS)',
  run({ exchanges }) {
    const out: Finding[] = [];
    const seen = new Set<string>();
    exchanges.forEach((ex, i) => {
      const code = ex.failure?.corsError;
      if (!code) return;
      const key = `${code}|${originOf(ex.url)}`;
      if (seen.has(key)) return;
      seen.add(key);
      const page = exchanges
        .slice(0, i)
        .reverse()
        .find((e) => e.resourceType === 'Document');
      const pageOrigin = originOf(ex.initiatorUrl ?? page?.url ?? ex.url);
      const r = corsReason(code, pageOrigin);
      out.push({
        id: `cors-blocked:${key}`,
        ruleId: 'cors-blocked',
        severity: 'critical',
        title: `A call to ${hostOf(ex.url)} was blocked by CORS`,
        explanation: `The page at ${pageOrigin} called ${hostOf(ex.url)}. ${r.why}`,
        evidence: `${ex.method} ${ex.url} — ${code}.`,
        fix: r.fix,
        stepIds: [ex.id],
        confidence: 'certain',
        priority: 85,
      });
    });
    return out;
  },
};
