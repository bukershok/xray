import { hostOf, pathOf } from '../../sites';
import type { Finding, Rule } from '../types';

export const errorStatus: Rule = {
  id: 'error-status',
  checks: 'Pages and calls that answered with a server error',
  run({ exchanges }) {
    const out: Finding[] = [];
    for (const ex of exchanges) {
      const status = ex.response?.status ?? 0;
      const isPage = ex.resourceType === 'Document';
      if (!(status >= 500 || (isPage && status >= 400))) continue;
      out.push({
        id: `error-status:${ex.id}`,
        ruleId: 'error-status',
        severity: status >= 500 ? 'critical' : 'warning',
        title: `${isPage ? 'The page' : 'A call to'} ${hostOf(ex.url)}${pathOf(ex.url)} answered ${status}`,
        explanation:
          status >= 500
            ? 'The server failed while handling this request. The cause is on the server, so its logs will say more.'
            : 'The server refused or could not find this page.',
        evidence: `${ex.method} ${ex.url} → ${status} ${ex.response?.statusText ?? ''}`.trim(),
        fix:
          status >= 500 ? 'Look up this request in the server logs at the same time.' : undefined,
        stepIds: [ex.id],
        confidence: 'certain',
        priority: 60,
      });
    }
    return out;
  },
};
