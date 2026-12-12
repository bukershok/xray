import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { analyze } from '../findings';
import { insightsOf } from '../insights';
import { recordingSchema, type Recording } from '../model';
import { fromShareFile, toShareFile } from '../share';
import { harToRecording, MAX_HAR_CHARACTERS, MAX_HAR_ENTRIES } from '.';

type HarName = 'login-redirect' | 'cors-preflight' | 'failed-requests';

function harText(name: HarName): string {
  const path = fileURLToPath(new URL(`../../test/fixtures/${name}.har`, import.meta.url));
  return readFileSync(path, 'utf8');
}

function importHar(text: string): Recording {
  const result = harToRecording(text, { id: 'har-test', name: 'Imported' });
  if (!result.ok) throw new Error(result.error);
  return result.recording;
}

function errorOf(text: string): string {
  const result = harToRecording(text, { id: 'x', name: 'x' });
  return result.ok ? '' : result.error;
}

describe('harToRecording: login redirect chain (Chrome)', () => {
  const rec = importHar(harText('login-redirect'));

  it('builds a valid recording marked as imported', () => {
    expect(recordingSchema.safeParse(rec).success).toBe(true);
    expect(rec.source).toBe('har');
    expect(rec.startUrl).toBe('https://app.example.test/dashboard');
    expect(rec.browser).toBe('Imported HAR file from WebInspector 537.36');
    expect(rec.storage).toEqual([]);
  });

  it('joins redirect hops into one request, resolving a relative Location', () => {
    const chain = rec.exchanges.filter((e) => e.requestId === rec.exchanges[3]!.requestId);
    expect(chain.map((e) => [e.hop, e.url])).toEqual([
      [0, 'https://idp.example.test/login'],
      [1, 'https://app.example.test/callback?code=AUTHCODE-9f8e7d6c5b4a39281706&state=st4te'],
      [2, 'https://app.example.test/dashboard'],
    ]);
    expect(chain[1]!.redirectTo).toBe('https://app.example.test/dashboard');
    expect(new Set(rec.exchanges.map((e) => e.id)).size).toBe(rec.exchanges.length);
  });

  it('reads sent and set cookies, taking missing flags from the earlier Set-Cookie', () => {
    const callback = rec.exchanges.find((e) => e.url.includes('/callback'))!;
    expect(callback.cookiesSet.map((c) => c.name)).toEqual(['app_session', 'theme']);
    const dashboard = rec.exchanges.find((e) => e.hop === 2)!;
    const session = dashboard.cookiesSent.find((c) => c.name === 'app_session')!;
    expect(session).toMatchObject({ domain: 'app.example.test', httpOnly: true, secure: true });
    expect(session.sameSite).toBe('Lax');
  });

  it('tells a sensible story and finds the sign-in', () => {
    const analysis = analyze(rec);
    const hosts = analysis.story.steps.map((s) => s.host);
    expect(hosts.slice(0, 2)).toEqual(['app.example.test', 'idp.example.test']);
    expect(analysis.story.steps.some((s) => s.kind === 'redirect')).toBe(true);
    expect(analysis.counts.critical).toBe(0);
    const signIn = insightsOf(rec, analysis.story).signIn;
    expect(signIn.flows[0]?.protocol).toMatch(/oauth2|oidc/);
  });
});

describe('harToRecording: CORS (Firefox, no Chrome fields)', () => {
  const rec = importHar(harText('cors-preflight'));

  it('guesses request types from headers', () => {
    expect(rec.exchanges.map((e) => e.resourceType)).toEqual([
      'Document',
      'Preflight',
      'Fetch',
      'Fetch',
    ]);
  });

  it('marks a CORS failure only when the check request proves it', () => {
    const [, , cart, prices] = rec.exchanges;
    expect(cart?.failure?.corsError).toBe('PreflightMissingAllowOriginHeader');
    expect(cart?.response).toBeUndefined();
    expect(prices?.failure).toMatchObject({ errorText: 'net::ERR_FAILED', canceled: false });
    expect(prices?.failure?.corsError).toBeUndefined();
  });

  it('names the CORS block as the cause', () => {
    const analysis = analyze(rec);
    expect(analysis.diagnosis?.ruleId).toBe('cors-blocked');
    expect(analysis.story.steps.filter((s) => s.problem).map((s) => s.path)).toEqual([
      '/v1/cart',
      '/v1/prices',
    ]);
  });
});

describe('harToRecording: failed requests (Burp)', () => {
  const result = harToRecording(harText('failed-requests'), { id: 'f', name: 'f' });

  it('skips entries that are not web requests or not HAR-shaped', () => {
    expect(result.ok && result.skipped).toBe(2);
  });

  it('keeps failures, errors and cancels apart', () => {
    if (!result.ok) throw new Error(result.error);
    const byPath = new Map(result.recording.exchanges.map((e) => [new URL(e.url).pathname, e]));
    expect(byPath.get('/app.js')?.failure?.errorText).toBe('net::ERR_NAME_NOT_RESOLVED');
    expect(byPath.get('/app.js')?.resourceType).toBe('Script');
    expect(byPath.get('/api/slow')?.failure?.canceled).toBe(true);
    const analysis = analyze(result.recording);
    expect(analysis.diagnosis?.ruleId).toBe('error-status');
    const problems = analysis.story.steps.filter((s) => s.problem).map((s) => s.path);
    expect(problems).toEqual(['/app.js', '/api/orders']);
  });
});

describe('harToRecording: refusing bad input', () => {
  it('says what is wrong and what to do', () => {
    expect(errorOf('not json')).toMatch(/not valid JSON.*Export HAR/);
    expect(errorOf('{}')).toMatch(/"log" is missing/);
    expect(errorOf('{"log":{"entries":{}}}')).toMatch(/"log.entries" is missing/);
    expect(errorOf('{"log":{"entries":[{}]}}')).toMatch(/no requests that Xray can read/);
  });

  it('refuses files over the limits', () => {
    const many = JSON.stringify({ log: { entries: Array.from({ length: MAX_HAR_ENTRIES + 1 }) } });
    expect(errorOf(many)).toMatch(/requests\. Xray reads up to/);
    expect(errorOf(' '.repeat(MAX_HAR_CHARACTERS + 1))).toMatch(/too big/);
  });

  it('refuses a file with only non-web addresses, and accepts a byte order mark', () => {
    const har = JSON.parse(harText('failed-requests')) as { log: { entries: unknown[] } };
    const dataOnly = { log: { entries: har.log.entries.slice(4, 5) } };
    expect(errorOf(JSON.stringify(dataOnly))).toMatch(/no web requests/);
    expect(importHar(`\uFEFF${harText('cors-preflight')}`).exchanges).toHaveLength(4);
  });
});

const CANARY = 'CANARY-HAR-SECRET-5d1e9a';

/** Plants the canary in every HAR field a secret can sit in, including ones Xray drops. */
function plantedHar(): string {
  const har = JSON.parse(harText('login-redirect')) as {
    log: {
      creator: { name: string };
      entries: Array<
        { request: Record<string, unknown>; response: Record<string, unknown> } & Record<
          string,
          unknown
        >
      >;
    };
  };
  har.log.creator.name = CANARY;
  const e = har.log.entries[5]!;
  e.request['url'] = `https://app.example.test/dashboard?access_token=${CANARY}`;
  e.request['headers'] = [
    { name: 'Cookie', value: `app_session=${CANARY}` },
    { name: 'Authorization', value: `Bearer ${CANARY}` },
    { name: 'X-Custom-Thing', value: CANARY },
    { name: '__proto__', value: CANARY },
  ];
  e.request['cookies'] = [{ name: 'app_session', value: CANARY }];
  e.request['postData'] = { text: `password=${CANARY}&code=${CANARY}` };
  e.response['status'] = 302;
  e.response['statusText'] = CANARY;
  e.response['headers'] = [{ name: 'Set-Cookie', value: `sid=${CANARY}; Secure` }];
  e.response['cookies'] = [{ name: 'sid', value: CANARY }];
  e.response['content'] = { mimeType: `text/${CANARY}`, text: CANARY };
  e.response['redirectURL'] = `/next?id_token=${CANARY}`;
  e.response['_error'] = CANARY;
  e['_initiator'] = { type: CANARY, url: `https://x.test/?token=${CANARY}` };
  e['serverIPAddress'] = CANARY;
  e['connection'] = CANARY;
  return JSON.stringify(har);
}

describe('HAR canary', () => {
  it('never lets a planted secret from a HAR file into a shared file', () => {
    const rec = importHar(plantedHar());
    expect(JSON.stringify(rec)).toContain(CANARY); // planted for real
    const { text } = toShareFile(rec);
    expect(decodeURIComponent(text)).not.toContain(CANARY);
  });

  it('never lets a secret through cookie objects or form fields given without raw text', () => {
    const har = JSON.parse(harText('failed-requests')) as {
      log: {
        entries: Array<{ request: Record<string, unknown>; response: Record<string, unknown> }>;
      };
    };
    const e = har.log.entries[0]!;
    e.request['postData'] = {
      params: [
        { name: 'password', value: CANARY },
        { name: 'note', value: CANARY },
      ],
    };
    e.response['cookies'] = [
      {
        name: 'sid',
        value: CANARY,
        domain: CANARY,
        path: `/p/${CANARY}`,
        expires: CANARY,
        sameSite: CANARY,
        httpOnly: true,
      },
    ];
    const rec = importHar(JSON.stringify(har));
    const first = rec.exchanges[0]!;
    expect(first.postData).toBe(`password=${CANARY}&note=${CANARY}`);
    expect(first.cookiesSet[0]?.attributes).toMatchObject({ httponly: '' });
    expect(decodeURIComponent(toShareFile(rec).text)).not.toContain(CANARY);
  });

  it('keeps the imported mark through sharing', () => {
    const rec = importHar(harText('login-redirect'));
    expect(fromShareFile(toShareFile(rec).text).recording.source).toBe('har');
  });
});
