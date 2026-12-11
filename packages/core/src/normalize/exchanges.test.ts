import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';

describe('buildExchanges', () => {
  const rec = loadFixture('saml-loop-staging');

  it('splits a redirect chain into one exchange per hop', () => {
    const first = rec.exchanges.filter((e) => e.requestId === rec.exchanges[0]!.requestId);
    expect(first.map((e) => new URL(e.url).pathname)).toEqual([
      '/dashboard',
      '/saml/login',
      '/sso',
    ]);
    expect(first[0]!.response?.status).toBe(302);
    expect(first[0]!.redirectTo).toContain('/saml/login');
  });

  it('reads the Set-Cookie line with its attributes', () => {
    const acs = rec.exchanges.find((e) => e.url.endsWith('/saml/acs'))!;
    const sid = acs.cookiesSet.find((c) => c.name === 'sid')!;
    expect(sid.attributes['samesite']).toBe('Strict');
    expect('httponly' in sid.attributes).toBe(true);
    expect(sid.blockedReasons).toEqual([]);
  });

  it('records the cookie the browser kept back, with the reason', () => {
    const dash = rec.exchanges.find((e) => e.url.includes('/dashboard?attempt=1'))!;
    expect(dash.cookiesSent).toEqual([
      expect.objectContaining({ name: 'sid', blockedReasons: ['SchemefulSameSiteStrict'] }),
    ]);
  });

  it('records CORS failures and refused cookies', () => {
    const cors = loadFixture('cors-missing-header').exchanges.find((e) => e.failure);
    expect(cors?.failure?.corsError).toBe('MissingAllowOriginHeader');
    const storage = loadFixture('storage-demo');
    const tracker = storage.exchanges
      .flatMap((e) => e.cookiesSet)
      .find((c) => c.name === 'tracker');
    expect(tracker?.blockedReasons).toEqual(['SameSiteNoneInsecure']);
    expect(storage.storage.map((s) => s.key).sort()).toEqual(['access_token', 'theme']);
  });
});
