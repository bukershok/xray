// Edge cases of the leak finder, the personal data check and the JWT check.
import { describe, expect, it } from 'vitest';
import { exchange, findingsOf, page, recordingOf } from '../../test/exchanges';
import { FIXTURES, loadFixture, PRIVACY_FIXTURES } from '../../test/fixtures';
import { maskRecording } from '../masking';
import { toShareFile } from '../share';
import { buildStory } from '../story';
import { RULES } from './registry';
import { analyze, runRules } from './run';

const NEW_RULES = [
  'token-leak',
  'personal-data-to-analytics',
  'weak-jwt',
  'open-redirect-likely',
  'csrf-missing',
  'trackers-before-consent',
  'clickjacking',
];

const APP = 'https://shop.example/';
const SESSION = '5013c0990af6ec737358ecdaf6b8a372';
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const jwt = (header: object, claims: object) => `${b64(header)}.${b64(claims)}.c2lnbmF0dXJl`;

/** The app page that set the session cookie, then one more request. */
const afterSignIn = (next: Parameters<typeof exchange>[0]) =>
  recordingOf(APP, [
    {
      ...page(APP),
      cookiesSet: [{ name: 'sid', value: SESSION, attributes: {}, blockedReasons: [] }],
    },
    exchange(next),
  ]);

describe('token-leak', () => {
  it('finds a session cookie value in the body sent to another site, naming only the cookie', () => {
    const rec = afterSignIn({
      url: 'https://api.partner.example/v1/events',
      method: 'POST',
      postData: JSON.stringify({ context: { s: SESSION } }),
    });
    const [f] = findingsOf(rec, 'token-leak');
    expect(f?.evidence).toMatch(
      /The sid cookie from step 1 reached api\.partner\.example in its body/,
    );
    expect(JSON.stringify(f)).not.toContain(SESSION);
  });

  it('accepts a bearer token sent to an API on another site, but not to analytics', () => {
    const header = { authorization: `Bearer ${SESSION}` };
    const api = afterSignIn({ url: 'https://api.partner.example/v1', requestHeaders: header });
    expect(findingsOf(api, 'token-leak')).toEqual([]);
    const ga = afterSignIn({
      url: 'https://www.google-analytics.com/g/collect',
      requestHeaders: header,
    });
    expect(findingsOf(ga, 'token-leak')[0]?.evidence).toMatch(/in a header/);
  });

  it('stays silent when a sign-in code goes back to the provider that made it', () => {
    const code = 'a1b2c3d4e5f6a7b8c9d0e1f2';
    const rec = recordingOf(APP, [
      page(APP),
      exchange({
        url: 'https://idp.example/authorize?client_id=shop',
        redirectTo: `${APP}callback?code=${code}`,
      }),
      page(`${APP}callback?code=${code}`),
      exchange({
        url: 'https://idp.example/oauth/token',
        method: 'POST',
        postData: `code=${code}`,
      }),
    ]);
    expect(findingsOf(rec, 'token-leak')).toEqual([]);
  });

  it('stays silent when a provider hands a code to a sign-in broker on a third site', () => {
    const code = 'a1b2c3d4e5f6a7b8c9d0e1f2';
    const broker = 'https://tenant.auth.example/login/callback';
    const rec = recordingOf(APP, [
      page(APP),
      page('https://tenant.auth.example/authorize?client_id=shop'),
      exchange({
        url: 'https://accounts.idp.example/o/auth',
        redirectTo: `${broker}?code=${code}`,
      }),
      page(`${broker}?code=${code}`),
    ]);
    expect(findingsOf(rec, 'token-leak')).toEqual([]);
  });

  it('says likely on a masked copy, where values are only compared by a short tag', () => {
    const rec = afterSignIn({ url: `https://api.partner.example/v1?s=${SESSION}` });
    expect(findingsOf(rec, 'token-leak')[0]?.confidence).toBe('certain');
    const [masked] = findingsOf(maskRecording(rec).recording, 'token-leak');
    expect(masked?.confidence).toBe('likely');
  });

  it('ignores short values, which match by chance', () => {
    const rec = recordingOf(APP, [
      {
        ...page(APP),
        cookiesSet: [{ name: 'sid', value: 'abc123', attributes: {}, blockedReasons: [] }],
      },
      exchange({ url: 'https://api.partner.example/v1?x=abc123' }),
    ]);
    expect(findingsOf(rec, 'token-leak')).toEqual([]);
  });
});

describe('personal-data-to-analytics', () => {
  const PHONE = '+972 54-123-9876';

  it('finds a phone number from the sign-in form in an analytics body', () => {
    const rec = recordingOf(APP, [
      exchange({
        url: `${APP}login`,
        method: 'POST',
        postData: `phone=${encodeURIComponent(PHONE)}&otp=123456`,
      }),
      exchange({
        url: 'https://api.mixpanel.com/track',
        method: 'POST',
        postData: JSON.stringify({ properties: { distinct: '972541239876' } }),
      }),
    ]);
    const [f] = findingsOf(rec, 'personal-data-to-analytics');
    expect(f?.title).toMatch(/phone number/);
    expect(f?.evidence).toMatch(
      /from the sign-in form \(.+\) reached api\.mixpanel\.com in its body/,
    );
    expect(JSON.stringify(f)).not.toContain('1239876');
  });

  it('finds the email claim of a token in an analytics address', () => {
    const token = jwt({ alg: 'RS256' }, { email: 'dana@shop.example', exp: 1 });
    const rec = recordingOf(APP, [
      exchange({ url: `${APP}api/me`, requestHeaders: { authorization: `Bearer ${token}` } }),
      exchange({ url: 'https://www.google-analytics.com/g/collect?uid=dana%40shop.example' }),
    ]);
    const [f] = findingsOf(rec, 'personal-data-to-analytics');
    expect(f?.evidence).toMatch(/email address from the claims of the authorization token/);
    expect(JSON.stringify(f)).not.toContain('dana@');
  });

  it('does not take an account number for a phone number', () => {
    const rec = recordingOf(APP, [
      exchange({ url: `${APP}login`, method: 'POST', postData: 'account=12345678&password=x' }),
      exchange({ url: 'https://www.google-analytics.com/g/collect?acct=12345678' }),
    ]);
    expect(findingsOf(rec, 'personal-data-to-analytics')).toEqual([]);
  });

  it('stays silent for other sites that are not analytics, and for numbers in other fields', () => {
    const rec = recordingOf(APP, [
      exchange({
        url: `${APP}login`,
        method: 'POST',
        postData: 'email=dana%40shop.example&order=12345678',
      }),
      exchange({ url: 'https://api.partner.example/v1?e=dana%40shop.example' }),
      exchange({ url: 'https://www.google-analytics.com/g/collect?n=12345678' }),
    ]);
    expect(findingsOf(rec, 'personal-data-to-analytics')).toEqual([]);
  });
});

describe('weak-jwt', () => {
  const at = (token: string, name = 'id_token') =>
    recordingOf(APP, [page(`${APP}callback#${name}=${token}`)]);
  const IDP = 'https://idp.example';

  it('warns about a provider token signed with a shared secret', () => {
    const [f] = findingsOf(at(jwt({ alg: 'HS256' }, { iss: IDP, sub: 'x' })), 'weak-jwt');
    expect(f?.title).toBe(
      'The id_token token from idp.example is signed with a shared secret (HS256)',
    );
    expect(f?.confidence).toBe('likely');
  });

  it('stays silent for the app’s own HS256 token and for RS256 provider tokens', () => {
    expect(findingsOf(at(jwt({ alg: 'HS256' }, { iss: APP }), 'access_token'), 'weak-jwt')).toEqual(
      [],
    );
    expect(findingsOf(at(jwt({ alg: 'RS256' }, { iss: IDP })), 'weak-jwt')).toEqual([]);
  });
});

describe('the new checks on the privacy lab recordings', () => {
  it('give the same findings for a masked copy, and never show a value', () => {
    for (const name of PRIVACY_FIXTURES) {
      const raw = loadFixture(name);
      const rules = (r: typeof raw) => analyze(r).findings.map((f) => `${f.ruleId} ${f.severity}`);
      expect(rules(maskRecording(raw).recording), name).toEqual(rules(raw));
      const text = JSON.stringify(analyze(raw).findings);
      const values = raw.exchanges.flatMap((e) => e.cookiesSet.map((c) => c.value));
      for (const v of values.filter((x) => x.length >= 8)) expect(text, name).not.toContain(v);
      expect(text, name).not.toContain('dana@acme.test');
      const shared = toShareFile(raw).text;
      for (const v of values.filter((x) => x.length >= 8)) expect(shared, name).not.toContain(v);
      expect(decodeURIComponent(shared), name).not.toContain('dana@acme.test');
    }
  });

  it('never change the diagnosis, and only ever warn', () => {
    const added = new Set(NEW_RULES);
    const older = RULES.filter((r) => !added.has(r.id));
    for (const name of [...FIXTURES, ...PRIVACY_FIXTURES]) {
      const rec = loadFixture(name);
      const before = runRules(rec, buildStory(rec), older).find((f) => f.severity === 'critical');
      const after = analyze(rec);
      expect(after.diagnosis?.id, name).toBe(before?.id);
      const added = after.findings.filter((f) => NEW_RULES.includes(f.ruleId));
      expect(
        added.filter((f) => f.severity !== 'warning'),
        name,
      ).toEqual([]);
    }
  });
});
