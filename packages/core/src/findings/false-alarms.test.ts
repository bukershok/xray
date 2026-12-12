// False alarms seen on real public sites, rebuilt as small synthetic exchanges (raw recordings of
// public sites are not kept in the repository).
import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { looksLikeSessionCookie } from '../knowledge';
import { maskRecording } from '../masking';
import type { Exchange, Recording } from '../model';
import { analyze } from './run';

const base = loadFixture('saml-prod-working');
const LONG_VALUE = '6682808901e0967ab43a0ff83fcb405d';
const ONE_YEAR = String(365 * 24 * 3600);

/** The working login, with one extra request at the end. */
function withExtra(extra: Partial<Exchange>): Recording {
  const last = base.exchanges.at(-1)!;
  const ex: Exchange = {
    ...last,
    id: 'extra',
    requestId: 'extra',
    cookiesSet: [],
    failure: undefined,
    ...extra,
  };
  return { ...base, exchanges: [...base.exchanges, ex] };
}

const byRule = (rec: Recording, ruleId: string) =>
  analyze(rec).findings.filter((f) => f.ruleId === ruleId);

describe('long-lived-session ignores flag cookies', () => {
  const setLoggedIn = (value: string) =>
    withExtra({
      url: 'https://github.com/',
      cookiesSet: [
        { name: 'logged_in', value, attributes: { 'max-age': ONE_YEAR }, blockedReasons: [] },
      ],
    });

  it('stays silent for logged_in=no that lasts a year', () => {
    expect(byRule(setLoggedIn('no'), 'long-lived-session')).toEqual([]);
  });

  it('still fires when the same cookie holds a long random value', () => {
    const [f] = byRule(setLoggedIn(LONG_VALUE), 'long-lived-session');
    expect(f?.title).toMatch(/logged_in session lasts/);
  });

  it('judges flag words and short plain values as flags, masked values as unknown', () => {
    for (const value of ['no', 'yes', 'TRUE', '0', '1', 'abc123']) {
      expect(looksLikeSessionCookie('logged_in', value), value).toBe(false);
    }
    expect(looksLikeSessionCookie('sid', LONG_VALUE)).toBe(true);
    expect(looksLikeSessionCookie('sid', '••••#ab12')).toBe(true);
    expect(looksLikeSessionCookie('sid', '••••')).toBe(true);
  });

  it('still fires on a masked copy of a recording', () => {
    const masked = maskRecording(loadFixture('saml-loop-staging')).recording;
    const [f] = byRule(masked, 'long-lived-session');
    expect(f?.title).toMatch(/sid session lasts 30 days/);
  });
});

describe('cors-blocked on a tracker call', () => {
  const blocked = (url: string, resourceType = 'Fetch') =>
    withExtra({
      url,
      resourceType,
      initiatorUrl: 'https://slack.com/',
      response: undefined,
      failure: {
        errorText: 'net::ERR_FAILED',
        corsError: 'MissingAllowOriginHeader',
        canceled: false,
      },
    });

  it('is a warning for a tracking pixel on another site', () => {
    const rec = blocked('https://ibc-flow.techtarget.com/a/gif.gif?d=1');
    const [f] = byRule(rec, 'cors-blocked');
    expect(f?.severity).toBe('warning');
    expect(f?.explanation).toMatch(/likely a tracker or analytics call/);
    expect(f?.explanation).toMatch(/likely does not need its answer/);
    expect(analyze(rec).diagnosis).toBeUndefined();
  });

  it('is a warning for a known analytics host', () => {
    const [f] = byRule(blocked('https://www.google-analytics.com/g/collect'), 'cors-blocked');
    expect(f?.severity).toBe('warning');
  });

  it('does not let a blocked pixel hide a blocked API call on the same host', () => {
    const pixel = blocked('https://api.partner.example/p.gif');
    const api = { ...pixel.exchanges.at(-1)!, id: 'api', url: 'https://api.partner.example/v1' };
    const rec = { ...pixel, exchanges: [...pixel.exchanges, api] };
    const found = byRule(rec, 'cors-blocked');
    expect(found.map((f) => f.severity)).toEqual(['critical', 'warning']);
    expect(analyze(rec).diagnosis?.stepIds).toEqual(['api']);
  });

  it('stays critical for an API on another site', () => {
    const [f] = byRule(blocked('https://api.partner.example/v1/orders'), 'cors-blocked');
    expect(f?.severity).toBe('critical');
  });

  it('stays critical for an image on the page’s own site', () => {
    const [f] = byRule(blocked('https://files.slack.com/img/logo.png', 'Image'), 'cors-blocked');
    expect(f?.severity).toBe('critical');
  });
});

describe('token-in-url with an analytics key', () => {
  const at = (url: string) => byRule(withExtra({ url }), 'token-in-url');

  it('reports a telemetry apikey as a likely public key, not a warning', () => {
    const found = at('https://browser.events.data.microsoft.com/OneCollector/1.0/?apikey=abc-123');
    expect(found).toHaveLength(1);
    expect(found[0]?.severity).toBe('pass');
    expect(found[0]?.title).toMatch(/likely a public key for an analytics service/);
  });

  it('keeps a real token on the same host as a warning', () => {
    const found = at('https://browser.events.data.microsoft.com/?access_token=abc-123');
    expect(found.map((f) => f.severity)).toEqual(['warning']);
  });

  it('keeps an apikey sent to an ordinary API as a warning', () => {
    const found = at('https://api.partner.example/v1?apikey=abc-123');
    expect(found.map((f) => f.severity)).toEqual(['warning']);
  });
});

describe('password-over-http', () => {
  const post = (url: string, postData: string) =>
    byRule(withExtra({ url, method: 'POST', postData }), 'password-over-http');

  it('fires for a JSON sign-in to an http address, without showing the value', () => {
    const [f] = post('http://shop.example/api/login', '{"email":"a@b.c","password":"hunter2-x"}');
    expect(f?.severity).toBe('warning');
    expect(f?.evidence).toMatch(/password/);
    expect(JSON.stringify(f)).not.toContain('hunter2-x');
  });

  it('stays silent over https and on loopback hosts', () => {
    const form = 'username=dana&password=hunter2-x';
    for (const url of [
      'https://shop.example/login',
      'http://localhost:4100/login',
      'http://app.localhost:4103/login',
      'http://127.0.0.2/login',
      'http://[::1]:8080/login',
    ]) {
      expect(post(url, form), url).toEqual([]);
    }
  });
});
