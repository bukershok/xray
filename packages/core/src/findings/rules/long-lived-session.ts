import { cookieLifetimeSeconds, describeLifetime } from '../../decode';
import { nameList, sessionCookiesBySite } from '../session-cookies';
import type { Finding, Rule } from '../types';

/** Cookie names listed in the evidence before "and N more". */
const MAX_NAMES = 6;

const LIMIT_SECONDS = 7 * 24 * 3600;

export const longLivedSession: Rule = {
  id: 'long-lived-session',
  checks: 'Session cookies that stay valid for too long',
  run({ exchanges }) {
    const out: Finding[] = [];
    for (const [site, sets] of sessionCookiesBySite(exchanges)) {
      const long = sets
        .map(({ cookie, exchange }) => ({
          cookie,
          exchange,
          life: cookieLifetimeSeconds(cookie.attributes, exchange.startedAt),
        }))
        .filter((x): x is typeof x & { life: number } => x.life !== null && x.life > LIMIT_SECONDS)
        .sort((a, b) => b.life - a.life);
      const first = long[0];
      if (!first) continue;
      const names = long.map((x) => x.cookie.name);
      const longest = describeLifetime(first.life);
      const one = long.length === 1;
      out.push({
        id: `long-lived-session:${site}`,
        ruleId: 'long-lived-session',
        severity: 'warning',
        title: one
          ? `The ${names[0]} session lasts ${longest}`
          : `${long.length} login cookies on ${site.replace(/^https?:\/\//, '')} last up to ${longest}`,
        explanation: one
          ? `A stolen ${names[0]} cookie stays useful for ${longest}.`
          : `${nameList(names)} stay valid for up to ${longest}. A stolen copy stays useful that long, unless the service checks it in other ways.`,
        evidence: one
          ? first.cookie.attributes['max-age']
            ? `Max-Age=${first.cookie.attributes['max-age']}`
            : `Expires=${first.cookie.attributes['expires']}`
          : long
              .slice(0, MAX_NAMES)
              .map((x) => `${x.cookie.name}: ${describeLifetime(x.life)}`)
              .join(', ') +
            (long.length > MAX_NAMES ? `, and ${long.length - MAX_NAMES} more` : ''),
        fix: 'Keep sessions to hours or a few days, and renew them while the person is active.',
        stepIds: [...new Set(long.map((x) => x.exchange.id))].slice(0, 3),
        confidence: 'likely',
        priority: 20,
      });
    }
    return out;
  },
};
