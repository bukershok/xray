import { looksLikeJwt } from '../../decode';
import { TOKEN_PARAMS } from '../../knowledge';
import type { Finding, Rule } from '../types';

export const tokenInStorage: Rule = {
  id: 'token-in-storage',
  checks: 'Tokens kept where any page script can read them',
  run({ recording }) {
    return recording.storage
      .filter((item) => looksLikeJwt(item.value) || TOKEN_PARAMS.has(item.key.toLowerCase()))
      .map((item): Finding => ({
        id: `token-in-storage:${item.area}:${item.origin}:${item.key}`,
        ruleId: 'token-in-storage',
        severity: 'warning',
        title: `A token is kept in ${item.area} storage (${item.key})`,
        explanation:
          'Any script on the page can read browser storage, so an injected script can steal this token.',
        evidence: `${item.origin} stored ${item.key}.`,
        fix: 'Keep tokens in HttpOnly cookies, or only in memory.',
        stepIds: [],
        confidence: 'likely',
        priority: 20,
      }));
  },
};
