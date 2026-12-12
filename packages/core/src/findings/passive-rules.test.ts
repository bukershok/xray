// Edge cases of the passive security checks and the consent check.
import { describe, expect, it } from 'vitest';
import { exchange, findingsOf, page, recordingOf, sentCookie } from '../../test/exchanges';
import type { Exchange } from '../model';

const APP = 'https://shop.example/';
const SESSION = '5013c0990af6ec737358ecdaf6b8a372';

describe('csrf-missing', () => {
  const post = (extra: Partial<Exchange>, sameSite?: string, source?: 'har') =>
    recordingOf(
      APP,
      [
        page(APP),
        exchange({
          url: `${APP}api/profile`,
          method: 'POST',
          postData: 'display_name=Dana',
          cookiesSent: [sentCookie('session_id', SESSION, sameSite)],
          ...extra,
        }),
      ],
      source ? { source } : {},
    );

  it('fires for a cookie with no SameSite, and says Chrome likely blocks it', () => {
    const [f] = findingsOf(post({}), 'csrf-missing');
    expect(f?.confidence).toBe('likely');
    expect(f?.explanation).toMatch(/no SameSite attribute\. Chrome then treats it as Lax/);
    expect(JSON.stringify(f)).not.toContain(SESSION);
  });

  it('stays silent with protection, a Lax cookie, a sign-in, a bearer token or unknown details', () => {
    const cases = [
      post({ postData: 'display_name=Dana&authenticity_token=abc' }),
      post({ requestHeaders: { 'x-requested-with': 'XMLHttpRequest' } }),
      post({}, 'Lax'),
      post({ postData: 'username=dana&password=x' }),
      post({ postData: 'SAMLResponse=PHNhbWw%2B&RelayState=1' }),
      post({ requestHeaders: { authorization: 'Bearer abc' } }),
      post({ method: 'GET', postData: undefined }),
      post({}, undefined, 'har'),
      post({ url: 'https://api.partner.example/v1' }),
    ];
    for (const rec of cases) expect(findingsOf(rec, 'csrf-missing')).toEqual([]);
  });
});

describe('open-redirect-likely', () => {
  const hop = (url: string, redirectTo: string) =>
    exchange({ url, resourceType: 'Document', redirectTo });

  it('stays silent when a provider sends the browser back to the app', () => {
    const rec = recordingOf(APP, [
      page(APP),
      hop(
        `https://idp.example/authorize?redirect_uri=${encodeURIComponent(`${APP}cb`)}`,
        `${APP}cb?code=x`,
      ),
    ]);
    expect(findingsOf(rec, 'open-redirect-likely')).toEqual([]);
  });

  it('stays silent when a second provider returns to the first, seen earlier in the sign-in', () => {
    const back = 'https://tenant.auth.example/login/callback';
    const rec = recordingOf(APP, [
      page(APP),
      page('https://tenant.auth.example/authorize'),
      hop(
        `https://accounts.idp.example/o/auth?redirect_uri=${encodeURIComponent(back)}`,
        `${back}?code=x`,
      ),
    ]);
    expect(findingsOf(rec, 'open-redirect-likely')).toEqual([]);
  });

  it('stays silent for a path, and for a redirect that goes somewhere else', () => {
    const rec = recordingOf(APP, [
      hop(`${APP}go?next=%2Faccount`, `${APP}account`),
      hop(`${APP}go?next=${encodeURIComponent('https://evil.example/x')}`, `${APP}home`),
    ]);
    expect(findingsOf(rec, 'open-redirect-likely')).toEqual([]);
  });

  it('fires for an address that starts with //', () => {
    const rec = recordingOf(APP, [
      hop(`${APP}go?url=%2F%2Fevil.example%2Fx`, 'https://evil.example/x'),
    ]);
    expect(findingsOf(rec, 'open-redirect-likely')[0]?.evidence).toMatch(
      /url set to an address on evil\.example/,
    );
  });
});

describe('clickjacking', () => {
  it('accepts CSP frame-ancestors, and ignores error pages and other sites', () => {
    const rec = recordingOf(APP, [
      page(APP, { 'content-security-policy': "default-src 'self'; frame-ancestors 'none'" }),
      page(`${APP}missing`, {}, 404),
      page('https://partner.example/'),
    ]);
    expect(findingsOf(rec, 'clickjacking')).toEqual([]);
  });
});

describe('trackers-before-consent', () => {
  const GA = 'https://www.google-analytics.com/g/collect?v=2';
  const BANNER = 'https://cdn.cookielaw.org/scripttemplates/otSDKStub.js';
  const banner = exchange({ url: BANNER, resourceType: 'Script' });
  const hit = (q = '') => exchange({ url: `${GA}${q}`, resourceType: 'Image' });
  const consent = sentCookie('OptanonAlertBoxClosed', '2026-12-12T10:00:00.000Z');

  it('reports every tracker call when a banner loaded but no choice was ever recorded', () => {
    const [f] = findingsOf(
      recordingOf(APP, [page(APP), banner, hit(), hit()]),
      'trackers-before-consent',
    );
    expect(f?.evidence).toMatch(
      /no consent cookie appeared .* 2 calls to www\.google-analytics\.com ran anyway/,
    );
  });

  it('stays silent with no banner and no consent cookie: the site may not need consent', () => {
    expect(findingsOf(recordingOf(APP, [page(APP), hit()]), 'trackers-before-consent')).toEqual([]);
  });

  it('stays silent for a returning visitor whose choice is sent from the first request', () => {
    const rec = recordingOf(APP, [{ ...page(APP), cookiesSent: [consent] }, banner, hit()]);
    expect(findingsOf(rec, 'trackers-before-consent')).toEqual([]);
  });

  it('with a consent cookie set by script, counts only calls before the last request without it', () => {
    const rec = recordingOf(APP, [
      page(APP),
      banner,
      hit('&en=early'),
      exchange({ url: `${APP}api/cart` }),
      hit('&en=after-click'),
      exchange({ url: `${APP}api/cart`, cookiesSent: [consent] }),
    ]);
    const [f] = findingsOf(rec, 'trackers-before-consent');
    expect(f?.evidence).toMatch(/^One call to www\.google-analytics\.com ran before/);
    expect(f?.stepIds).toEqual(['ex2']);
  });

  it('does not count loading the code, or calls that say consent was refused', () => {
    const rec = recordingOf(APP, [
      page(APP),
      banner,
      exchange({ url: 'https://www.googletagmanager.com/gtag/js?id=G-1', resourceType: 'Script' }),
      hit('&gcs=G100'),
    ]);
    expect(findingsOf(rec, 'trackers-before-consent')).toEqual([]);
  });
});
