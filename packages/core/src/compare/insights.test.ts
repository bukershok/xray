import { describe, expect, it } from 'vitest';
import { FIXTURES, loadFixture, type FixtureName } from '../../test/fixtures';
import { parseFormBody } from '../decode';
import type { Recording } from '../model';
import { searchParamsOf } from '../sites';
import { compareRecordings } from './compare';
import type { InsightDifference } from './types';

const run = (a: FixtureName, b: FixtureName) => compareRecordings(loadFixture(a), loadFixture(b));
const find = (list: InsightDifference[], label: string) => list.find((d) => d.label === label);

describe('compare insights: sign-in on a sub-domain', () => {
  const result = run('sso-subdomain-broken', 'sso-subdomain-working');

  it('puts the missing login cookie first, above the different start address', () => {
    expect(result.first).toMatchObject({
      group: 'cookies',
      label: 'Login cookie app_session',
      a: 'not seen',
      b: 'set',
      weight: 3,
    });
    expect(result.first?.bStepId).toBeDefined();
  });

  it('keeps the missing login cookie first when another login cookie only lives longer', () => {
    const broken = structuredClone(loadFixture('sso-subdomain-broken'));
    for (const ex of broken.exchanges) {
      for (const c of ex.cookiesSet) if (c.name === 'auth_session') c.attributes['max-age'] = '60';
    }
    const changed = compareRecordings(broken, loadFixture('sso-subdomain-working'));
    expect(changed.first?.label).toBe('Login cookie app_session');
    expect(find(changed.insights, 'Cookie auth_session: Lifetime')?.weight).toBe(1);
  });

  it('counts the sign-in rounds', () => {
    expect(find(result.insights, 'Sign-in stage: Provider sends the answer back')).toMatchObject({
      a: 'ran 4 times',
      b: 'ran once',
    });
  });

  it('lists an API seen in one run only as a minor difference', () => {
    const api = result.insights.find((d) => d.group === 'apis');
    expect(api).toMatchObject({ kind: 'api-missing', weight: 1, a: 'not called' });
  });
});

describe('compare insights: SAML answer sent to an old address', () => {
  const result = run('saml-bad-response', 'saml-prod-working');

  it('finds the changed address when the steps are the same', () => {
    expect(result.differences).toEqual([]);
    expect(result.first).toMatchObject({
      group: 'sign-in',
      kind: 'sign-in-address',
      label: 'Response addressed to',
      a: 'localhost:4102/saml/old-acs',
      b: 'localhost:4101/saml/acs',
    });
    expect(result.first?.aStepId).toBeDefined();
    expect(result.first?.bStepId).toBeDefined();
  });

  it('matches the app hosts, so addresses that only differ by host are not reported', () => {
    expect(find(result.insights, 'ACS address')).toBeUndefined();
    expect(result.insights).toHaveLength(1);
  });
});

describe('compare insights: SAML loop on staging', () => {
  const result = run('saml-loop-staging', 'saml-prod-working');

  it('keeps the step difference first when no insight weighs more', () => {
    expect(result.first).toMatchObject({ label: 'Cookie sid: SameSite', a: 'Strict', b: 'Lax' });
    expect(result.first && 'group' in result.first).toBe(false);
  });

  it('says in plain words why the browser kept the cookie back', () => {
    expect(find(result.insights, 'Cookie sid sent')).toMatchObject({
      group: 'cookies',
      a: 'kept back: SameSite=Strict, visit came from another site',
      b: 'sent',
    });
    expect(JSON.stringify(result.insights)).not.toContain('SchemefulSameSiteStrict');
  });

  it('ranks cookie state first, then the sign-in loop', () => {
    expect(result.insights.map((d) => d.weight)).toEqual(
      [...result.insights.map((d) => d.weight)].sort((x, y) => y - x),
    );
    expect(find(result.insights, 'Sign-in stage: App asks the login provider')).toMatchObject({
      a: 'ran 4 times',
      b: 'ran once',
    });
  });
});

describe('compare insights: security and API sign-in', () => {
  it('finds a changed TLS setup on the same host as a minor difference', () => {
    const page = loadFixture('tls-secure-page');
    const changed = structuredClone(page);
    for (const ex of changed.exchanges) {
      const tls = ex.connection?.tls;
      if (!tls) continue;
      tls.protocol = 'TLS 1.2';
      tls.certificate.issuer = 'Other Test Authority';
    }
    const insights = compareRecordings(changed, page).insights;
    expect(find(insights, 'TLS version for secure.acme.test:4443')).toMatchObject({
      group: 'security',
      weight: 1,
      a: 'TLS 1.2',
      b: 'TLS 1.3',
    });
    expect(find(insights, 'Certificate issuer for secure.acme.test:4443')?.a).toBe(
      'Other Test Authority',
    );
  });

  it('finds a security header sent in one run only', () => {
    const page = loadFixture('tls-secure-page');
    const changed = structuredClone(page);
    for (const ex of changed.exchanges) {
      if (!ex.response) continue;
      ex.response.headers = Object.fromEntries(
        Object.entries(ex.response.headers).filter(
          ([name]) => !/^strict-transport-security$/i.test(name),
        ),
      );
    }
    const header = find(
      compareRecordings(changed, page).insights,
      'Header Strict-Transport-Security',
    );
    expect(header).toMatchObject({ group: 'security', weight: 1, a: 'not sent', b: 'sent' });
    expect(header?.aStepId).toBeDefined();
  });

  it('finds an API call that failed in one run and a changed way of signing in', () => {
    const insights = run('expired-token', 'tls-secure-page').insights;
    const api = 'API GET localhost:4100/api/me';
    expect(find(insights, api)).toMatchObject({ kind: 'api-failed', a: 'failed (401)' });
    expect(find(insights, `Sign-in sent to ${api}`)).toMatchObject({
      a: 'Bearer token (JWT)',
      b: 'Bearer token (JWT), Cookies',
    });
    expect(find(insights, 'Encryption to localhost:4100')).toMatchObject({
      a: 'not encrypted',
      b: 'encrypted',
    });
  });

  it.each(FIXTURES)('%s: a run compared with itself has no insight differences', (name) => {
    const recording = loadFixture(name);
    expect(compareRecordings(recording, recording).insights).toEqual([]);
  });
});

/** Shorter values also occur in ordinary words, so they prove nothing. */
const MIN_LENGTH = 6;
const SECRET_PARAMS = ['code', 'state', 'access_token', 'id_token', 'SAMLResponse', 'password'];

function secretValues(recording: Recording): string[] {
  const values: string[] = recording.storage.map((s) => s.value);
  for (const ex of recording.exchanges) {
    values.push(...ex.cookiesSent.map((c) => c.value), ...ex.cookiesSet.map((c) => c.value));
    const auth = ex.requestHeaders['authorization'];
    if (auth) values.push(auth, auth.replace(/^\w+\s+/, ''));
    for (const params of [searchParamsOf(ex.url), parseFormBody(ex.postData)]) {
      for (const name of SECRET_PARAMS) values.push(params?.get(name) ?? '');
    }
  }
  return values.filter((v) => v.length >= MIN_LENGTH);
}

describe('compare insights canary', () => {
  const PAIRS: Array<[FixtureName, FixtureName]> = [
    ['sso-subdomain-broken', 'sso-subdomain-working'],
    ['saml-loop-staging', 'saml-prod-working'],
    ['saml-bad-response', 'saml-prod-working'],
    ['expired-token', 'tls-secure-page'],
  ];

  it.each(PAIRS)('%s and %s: no cookie or token value appears', (x, y) => {
    const a = loadFixture(x);
    const b = loadFixture(y);
    const secrets = [...secretValues(a), ...secretValues(b)];
    expect(secrets.length).toBeGreaterThan(0);
    // Everything but the aligned rows. The rows hold the steps themselves, whose addresses can
    // carry a sign-in code; the window gets those steps with the recording anyway.
    const shown = JSON.stringify({ ...compareRecordings(a, b), rows: undefined });
    for (const secret of secrets) expect(shown).not.toContain(secret);
  });
});
