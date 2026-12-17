import { describe, expect, it } from 'vitest';
import { loadFixture, type FixtureName } from '../../test/fixtures';
import { buildStory } from '../story';
import { RULES } from './registry';
import type { Finding } from './types';

function run(ruleId: string, fixture: FixtureName): Finding[] {
  const recording = loadFixture(fixture);
  const rule = RULES.find((r) => r.id === ruleId)!;
  return rule.run({
    recording,
    story: buildStory(recording),
    exchanges: recording.exchanges,
    extensionExchanges: recording.extensionExchanges ?? [],
  });
}

const problems = (f: Finding[]) => f.filter((x) => x.severity !== 'pass');

// Every rule: one recording where it must fire, one where it must stay silent.
const CASES: Array<{
  rule: string;
  fires: FixtureName;
  silent: FixtureName;
  severity: string;
  title: RegExp;
}> = [
  {
    rule: 'cookie-withheld',
    fires: 'saml-loop-staging',
    silent: 'saml-prod-working',
    severity: 'critical',
    title: /sid cookie is set, but the browser does not send it back/,
  },
  {
    rule: 'cookie-rejected',
    fires: 'storage-demo',
    silent: 'saml-prod-working',
    severity: 'warning',
    title: /refused to store the tracker cookie/,
  },
  {
    rule: 'redirect-loop',
    fires: 'saml-loop-staging',
    silent: 'saml-prod-working',
    severity: 'critical',
    title: /loop/,
  },
  {
    rule: 'cors-blocked',
    fires: 'cors-missing-header',
    silent: 'saml-prod-working',
    severity: 'critical',
    title: /blocked by CORS/,
  },
  {
    rule: 'expired-token-sent',
    fires: 'expired-token',
    silent: 'saml-prod-working',
    severity: 'critical',
    title: /expired token/,
  },
  {
    rule: 'saml-response',
    fires: 'saml-bad-response',
    silent: 'saml-prod-working',
    severity: 'critical',
    title: /SAML response .* has problems/,
  },
  {
    rule: 'error-status',
    fires: 'server-error',
    silent: 'saml-prod-working',
    severity: 'critical',
    title: /answered 500/,
  },
  {
    rule: 'token-in-url',
    fires: 'token-in-url',
    silent: 'saml-prod-working',
    severity: 'warning',
    title: /access_token/,
  },
  {
    rule: 'long-lived-session',
    fires: 'saml-loop-staging',
    silent: 'saml-prod-working',
    severity: 'warning',
    title: /sid session lasts 30 days/,
  },
  {
    rule: 'session-cookie-readable',
    fires: 'storage-demo',
    silent: 'saml-prod-working',
    severity: 'warning',
    title: /auth_hint/,
  },
  {
    rule: 'token-in-storage',
    fires: 'storage-demo',
    silent: 'saml-prod-working',
    severity: 'warning',
    title: /access_token/,
  },
  {
    rule: 'password-over-http',
    fires: 'sso-subdomain-working',
    silent: 'tls-secure-page',
    severity: 'warning',
    title: /password is sent to auth\.acme\.test:4103 without encryption/,
  },
  {
    rule: 'login-cookie-not-secure',
    fires: 'tls-legacy-page',
    silent: 'tls-secure-page',
    severity: 'warning',
    title: /legacy_session login cookie/,
  },
  {
    rule: 'missing-hsts',
    fires: 'tls-legacy-page',
    silent: 'tls-secure-page',
    severity: 'warning',
    title: /secure\.acme\.test:4443 does not tell the browser to always use https/,
  },
  {
    rule: 'token-leak',
    fires: 'leak-demo',
    silent: 'clean-shop',
    severity: 'warning',
    title: /login secret reached another site/,
  },
  {
    rule: 'personal-data-to-analytics',
    fires: 'leak-demo',
    silent: 'clean-shop',
    severity: 'warning',
    title: /email address is sent to an analytics service \(www\.google-analytics\.com:4104\)/,
  },
  {
    rule: 'weak-jwt',
    fires: 'passive-check-demo',
    silent: 'clean-shop',
    severity: 'warning',
    title: /bearer token has no signature/,
  },
  {
    rule: 'open-redirect-likely',
    fires: 'passive-check-demo',
    silent: 'clean-shop',
    severity: 'warning',
    title: /shop\.acme\.test:4104\/go likely sends visitors to any site named in next/,
  },
  {
    rule: 'csrf-missing',
    fires: 'passive-check-demo',
    silent: 'clean-shop',
    severity: 'warning',
    title: /likely have no CSRF protection/,
  },
  {
    rule: 'trackers-before-consent',
    fires: 'consent-late',
    silent: 'clean-shop',
    severity: 'warning',
    title: /Trackers likely ran before the visitor chose cookie settings/,
  },
  {
    rule: 'clickjacking',
    fires: 'passive-check-demo',
    silent: 'clean-shop',
    severity: 'warning',
    title: /Pages of shop\.acme\.test:4104 can be shown inside another site/,
  },
  {
    rule: 'extension-sends-data',
    fires: 'extension-leaky',
    silent: 'extension-quiet',
    severity: 'warning',
    title: /An extension sent page data to another site: stats\.other\.test:4200/,
  },
];

describe('rules', () => {
  it('every registered rule has a test case', () => {
    expect(RULES.map((r) => r.id).sort()).toEqual(CASES.map((c) => c.rule).sort());
  });

  for (const c of CASES) {
    describe(c.rule, () => {
      it(`fires on ${c.fires}`, () => {
        const found = problems(run(c.rule, c.fires));
        expect(found.length).toBeGreaterThan(0);
        expect(found[0]!.severity).toBe(c.severity);
        expect(found[0]!.title).toMatch(c.title);
        expect(found[0]!.explanation.length).toBeGreaterThan(20);
      });
      it(`stays silent on ${c.silent}`, () => {
        expect(problems(run(c.rule, c.silent))).toEqual([]);
      });
    });
  }

  it('reports the valid SAML response as passed', () => {
    const passed = run('saml-response', 'saml-prod-working').filter((f) => f.severity === 'pass');
    expect(passed).toHaveLength(1);
  });

  it('explains why the bad SAML response is wrong', () => {
    const [f] = run('saml-response', 'saml-bad-response');
    expect(f!.explanation).toMatch(/old-acs/);
    expect(f!.explanation).toMatch(/expired/);
  });

  it('writes times for people, not as raw ISO text', () => {
    const [saml] = run('saml-response', 'saml-bad-response');
    const [token] = run('expired-token-sent', 'expired-token');
    expect(saml!.explanation).toMatch(/expired at [A-Z][a-z]{2} \d{1,2}, \d{4}, [\d:]{8} UTC/);
    for (const text of [saml!.explanation, token!.evidence]) {
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
  });
});
