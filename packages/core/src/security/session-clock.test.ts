import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { maskRecording } from '../masking';
import type { Exchange, Recording } from '../model';
import { clockScale } from './clock-scale';
import { securityReport } from './index';

const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 1, 9, 0, 0);

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const jwt = (claims: Record<string, unknown>) =>
  `${b64({ alg: 'HS256' })}.${b64(claims)}.c2lnbmF0dXJl`;

function exchange(id: string, at: number, extra: Partial<Exchange>): Exchange {
  return {
    id,
    requestId: id,
    hop: 0,
    url: 'https://app.example/api',
    method: 'GET',
    resourceType: 'Fetch',
    initiatorType: 'script',
    startedAt: at,
    requestHeaders: {},
    cookiesSent: [],
    cookiesSet: [],
    response: { status: 200, statusText: 'OK', headers: {} },
    ...extra,
  };
}

const setCookie = (name: string, attrs: Record<string, string>) => ({
  name,
  value: 'cookie-value-must-not-show',
  attributes: { path: '/', ...attrs },
  blockedReasons: [],
});

/** A session where the access token lives 5 minutes, the cookie 8 hours, then a logout. */
function handMade(): Recording {
  const token = jwt({ iat: (START + MINUTE) / 1000, exp: (START + 6 * MINUTE) / 1000 });
  const base = loadFixture('saml-prod-working');
  return {
    ...base,
    startUrl: 'https://app.example/',
    startedAt: START,
    endedAt: START + 10 * MINUTE,
    exchanges: [
      exchange('login', START + MINUTE, {
        url: 'https://app.example/login',
        cookiesSet: [setCookie('session_id', { 'max-age': '28800' }), setCookie('sso_session', {})],
      }),
      exchange('call', START + 2 * MINUTE, {
        requestHeaders: { authorization: `Bearer ${token}` },
      }),
      exchange('late', START + 7 * MINUTE, {}),
      exchange('logout', START + 9 * MINUTE, {
        url: 'https://app.example/logout',
        cookiesSet: [setCookie('sso_session', { 'max-age': '0' })],
      }),
    ],
    storage: [],
  };
}

describe('session clock', () => {
  it('fires: a token that had already run out, from a real recording', () => {
    const { clock } = securityReport(loadFixture('expired-token'));
    const [token] = clock.items;
    expect(token).toMatchObject({ kind: 'access-token', status: 'expired' });
    expect(token?.statusText).toMatch(/already run out when the recording first saw it/);
    expect(token?.endExchangeId).toBeDefined();
    expect(clock.meaning[0]).toMatch(/had already run out before the recording started/);
  });

  it('fires: a SAML assertion that arrived after its NotOnOrAfter time', () => {
    const { clock } = securityReport(loadFixture('saml-bad-response'));
    const saml = clock.items.find((i) => i.kind === 'saml-assertion');
    expect(saml?.status).toBe('expired');
    expect(saml?.name).toMatch(/^from /);
  });

  it('stays silent when nothing ran out, from a real recording', () => {
    const { clock, overview } = securityReport(loadFixture('saml-prod-working'));
    expect(clock.items.some((i) => i.status === 'expired' || i.status === 'removed')).toBe(false);
    expect(clock.meaning[0]).toMatch(/^Nothing ran out during the recording/);
    expect(overview.filter((l) => l.part === 'clock')).toEqual([]);
    const sid = clock.items.find((i) => i.name === 'sid');
    expect(sid).toMatchObject({ kind: 'login-cookie', lifetime: '8 hours', status: 'valid' });
  });

  it('shows a cookie with no end date as lasting until the browser closes', () => {
    const { clock } = securityReport(loadFixture('tls-secure-page'));
    const cookie = clock.items.find((i) => i.name === 'secure_session');
    expect(cookie).toMatchObject({ status: 'browser-session', to: 1, clipped: true });
  });

  it('explains a short token next to a long cookie, and a logout', () => {
    const { clock, overview } = securityReport(handMade());
    const token = clock.items.find((i) => i.kind === 'access-token');
    expect(token).toMatchObject({ createdFrom: 'claim', lifetime: '5 minutes', status: 'expired' });
    expect(token?.endExchangeId).toBe('late');
    const removed = clock.items.find((i) => i.name === 'sso_session');
    expect(removed).toMatchObject({
      status: 'removed',
      endExchangeId: 'logout',
      exchangeId: 'login',
    });
    expect(clock.meaning).toContain(
      'The access token lives 5 minutes but the login cookie session_id lives 8 hours: the app likely refreshes the token in the background.',
    );
    const line = overview.find((l) => l.part === 'clock' && l.tone === 'warn');
    expect(line?.text).toMatch(/This likely explains a sign-out\.$/);
    expect(overview.filter((l) => l.part === 'clock')).toEqual([line]);
  });

  it('notes a very short token in the overview when nothing ran out', () => {
    const rec = handMade();
    const early = { ...rec, endedAt: START + 3 * MINUTE, exchanges: rec.exchanges.slice(0, 2) };
    const lines = securityReport(early).overview.filter((l) => l.part === 'clock');
    expect(lines.map((l) => [l.tone, l.text])).toEqual([
      ['neutral', expect.stringMatching(/lives only 5 minutes, so the app must renew it often/)],
    ]);
  });

  it('stays silent about removing a cookie the browser never held', () => {
    const rec = handMade();
    const logout = rec.exchanges.at(-1)!;
    logout.cookiesSet = [setCookie('stale_session', { 'max-age': '0' })];
    const { clock, overview } = securityReport(rec);
    expect(clock.items.some((i) => i.name === 'stale_session')).toBe(false);
    expect(overview.some((l) => /removed/.test(l.text))).toBe(false);
  });

  it('names a token by where it was used before its claims', () => {
    const rec = handMade();
    const idLike = jwt({ nonce: 'n', exp: (START + 60 * MINUTE) / 1000 });
    rec.exchanges[1]!.requestHeaders = { authorization: `Bearer ${idLike}` };
    const bearer = securityReport(rec).clock.items.find((i) => i.name.startsWith('Bearer'));
    expect(bearer?.kind).toBe('access-token');
    // No iat claim: only the time left when first seen is known.
    expect(bearer?.lifetime).toMatch(/^at least /);
  });

  it('keeps the times on the masked copy, and never shows a value', () => {
    const raw = handMade();
    const masked = maskRecording(raw).recording;
    const a = securityReport(raw).clock;
    const b = securityReport(masked).clock;
    expect(b.items.map((i) => [i.kind, i.status, i.expiresAt])).toEqual(
      a.items.map((i) => [i.kind, i.status, i.expiresAt]),
    );
    const text = JSON.stringify(a);
    expect(text).not.toContain('cookie-value-must-not-show');
    expect(text).not.toContain('c2lnbmF0dXJl');
  });
});

describe('clock scale', () => {
  const end = START + 10 * MINUTE;
  it('draws the recording to scale and squeezes the time after it', () => {
    const scale = clockScale(START, end, end + 2 * 24 * 60 * MINUTE);
    expect(scale.place(START).at).toBe(0);
    expect(scale.place(end).at).toBeCloseTo(scale.now);
    const minute = scale.place(end + MINUTE).at;
    const hour = scale.place(end + 60 * MINUTE).at;
    expect(minute).toBeGreaterThan(scale.now);
    expect(hour).toBeGreaterThan(minute);
    expect(scale.place(end + 3 * 24 * 60 * MINUTE)).toEqual({ at: 1, clipped: true });
    expect(scale.ticks.at(-1)?.label).toBe('+1 day or more');
    expect(scale.text).toMatch(/stops at the edge/);
  });
});
