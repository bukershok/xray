import { z } from 'zod';
import { parseFormBody } from '../../decode';
import { isSignInSecret } from '../../masking';
import type { Exchange } from '../../model';
import { hostOf, originOf } from '../../sites';
import { isLoopback } from '../../sites';
import { nameList } from '../session-cookies';
import type { Finding, Rule } from '../types';

const jsonObject = z.record(z.string(), z.unknown());

/** Field names of a form or JSON body. Names only: values are never read. */
function bodyFieldNames(body: string | undefined): string[] {
  if (!body) return [];
  if (!body.trimStart().startsWith('{')) return [...(parseFormBody(body)?.keys() ?? [])];
  try {
    const parsed = jsonObject.safeParse(JSON.parse(body));
    return parsed.success ? Object.keys(parsed.data) : [];
  } catch {
    // Not JSON after all: no field names to check.
    return [];
  }
}

/**
 * A sign-in secret posted to a plain http address. Loopback hosts are left out: browsers treat
 * them as secure contexts, since the traffic never leaves this computer.
 */
function secretFields(ex: Exchange): string[] {
  if (ex.method !== 'POST' || !ex.url.startsWith('http:') || isLoopback(ex.url)) return [];
  return bodyFieldNames(ex.postData).filter(isSignInSecret);
}

function finding(origin: string, posts: Array<{ ex: Exchange; fields: string[] }>): Finding {
  const first = posts[0]!.ex;
  const fields = [...new Set(posts.flatMap((p) => p.fields))];
  const count = posts.length === 1 ? 'One sign-in request' : `${posts.length} sign-in requests`;
  return {
    id: `password-over-http:${origin}`,
    ruleId: 'password-over-http',
    severity: 'warning',
    title: `A password is sent to ${hostOf(first.url)} without encryption`,
    explanation:
      'The sign-in form sends the password over http, not https. Anyone on the same network, such as public Wi-Fi, can read it on the way.',
    evidence: `${count} to ${origin} carried ${nameList(fields)} over http.`,
    fix: 'Serve the sign-in page and the address it posts to over https only, and redirect http to https.',
    stepIds: posts.slice(0, 3).map((p) => p.ex.id),
    confidence: 'certain',
    priority: 45,
  };
}

export const passwordOverHttp: Rule = {
  id: 'password-over-http',
  checks: 'Passwords sent without encryption (http, not https)',
  run({ exchanges }) {
    const byOrigin = new Map<string, Array<{ ex: Exchange; fields: string[] }>>();
    for (const ex of exchanges) {
      const fields = secretFields(ex);
      if (!fields.length) continue;
      const origin = originOf(ex.url);
      byOrigin.set(origin, [...(byOrigin.get(origin) ?? []), { ex, fields }]);
    }
    return [...byOrigin.entries()].map(([origin, posts]) => finding(origin, posts));
  },
};
