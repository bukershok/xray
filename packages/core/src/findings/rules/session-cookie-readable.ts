import { hostOf } from '../../sites';
import { nameList, sessionCookiesBySite } from '../session-cookies';
import type { Finding, Rule } from '../types';

export const sessionCookieReadable: Rule = {
  id: 'session-cookie-readable',
  checks: 'Session cookies that page scripts can read',
  run({ exchanges }) {
    const out: Finding[] = [];
    for (const [site, sets] of sessionCookiesBySite(exchanges)) {
      const readable = sets.filter(({ cookie }) => !('httponly' in cookie.attributes));
      if (!readable.length) continue;
      const names = readable.map(({ cookie }) => cookie.name);
      const hosts = [...new Set(readable.map(({ exchange }) => hostOf(exchange.url)))];
      const one = names.length === 1;
      out.push({
        id: `session-cookie-readable:${site}`,
        ruleId: 'session-cookie-readable',
        severity: 'warning',
        title: one
          ? `Scripts can read the ${names[0]} cookie`
          : `Scripts can read ${names.length} login cookies on ${site.replace(/^https?:\/\//, '')}`,
        explanation: `${nameList(names)} ${one ? 'looks' : 'look'} like ${one ? 'a login cookie' : 'login cookies'} but ${one ? 'has' : 'have'} no HttpOnly attribute. Any script on the page, including an injected one, can read and send ${one ? 'it' : 'them'}. Some services do this on purpose, so their scripts can sign requests.`,
        evidence: `Set by ${nameList(hosts)} without HttpOnly: ${nameList(names, 8)}.`,
        fix: 'Add the HttpOnly attribute, unless page scripts must read the cookie.',
        stepIds: readable.slice(0, 3).map(({ exchange }) => exchange.id),
        confidence: 'likely',
        priority: 25,
      });
    }
    return out;
  },
};
