import { hostOf } from '../../sites';
import { nameList, sessionCookiesBySite } from '../session-cookies';
import type { Finding, Rule } from '../types';

export const loginCookieNotSecure: Rule = {
  id: 'login-cookie-not-secure',
  checks: 'Login cookies on https sites set without the Secure attribute',
  run({ exchanges }) {
    const out: Finding[] = [];
    for (const [site, sets] of sessionCookiesBySite(exchanges)) {
      const insecure = sets.filter(
        ({ cookie, exchange }) =>
          exchange.url.startsWith('https:') && !('secure' in cookie.attributes),
      );
      if (!insecure.length) continue;
      const names = insecure.map(({ cookie }) => cookie.name);
      const hosts = [...new Set(insecure.map(({ exchange }) => hostOf(exchange.url)))];
      const one = names.length === 1;
      out.push({
        id: `login-cookie-not-secure:${site}`,
        ruleId: 'login-cookie-not-secure',
        severity: 'warning',
        title: one
          ? `The ${names[0]} login cookie can be sent without encryption`
          : `${names.length} login cookies on ${site.replace(/^https?:\/\//, '')} can be sent without encryption`,
        explanation: `${nameList(names)} ${one ? 'looks' : 'look'} like ${one ? 'a login cookie' : 'login cookies'} but ${one ? 'has' : 'have'} no Secure attribute. The site uses https, but the browser will also send ${one ? 'it' : 'them'} on any plain http request to this site, where anyone on the network can read ${one ? 'it' : 'them'}.`,
        evidence: `Set over https by ${nameList(hosts)} without Secure: ${nameList(names, 8)}.`,
        fix: 'Add the Secure attribute to login cookies, so the browser sends them only over https.',
        stepIds: insecure.slice(0, 3).map(({ exchange }) => exchange.id),
        confidence: 'likely',
        priority: 25,
      });
    }
    return out;
  },
};
