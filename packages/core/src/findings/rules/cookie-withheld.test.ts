import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../../test/fixtures';
import { looksLikeSessionCookie, withheldReason } from '../../knowledge';
import type { Exchange, Recording, SentCookie } from '../../model';
import { analyze } from '../run';

const base = loadFixture('saml-prod-working');

function sent(name: string, blockedReasons: string[], path = '/'): SentCookie {
  return {
    name,
    value: 'v',
    domain: 'acme.test',
    path,
    httpOnly: false,
    secure: true,
    blockedReasons,
  };
}

/** The working login, with one extra request at the end. */
function withExtra(extra: Partial<Exchange>): Recording {
  const last = base.exchanges.at(-1)!;
  const ex: Exchange = { ...last, id: 'extra', requestId: 'extra', cookiesSet: [], ...extra };
  return { ...base, exchanges: [...base.exchanges, ex] };
}

const withheld = (rec: Recording) =>
  analyze(rec).findings.filter((f) => f.ruleId === 'cookie-withheld');

describe('cookie-withheld', () => {
  it('ignores an ordinary cookie kept back from an image that loaded', () => {
    const rec = withExtra({
      resourceType: 'Image',
      cookiesSent: [sent('theme', ['SameSiteLax'])],
    });
    expect(withheld(rec)).toHaveLength(0);
  });

  it('ignores a cookie for another host whose name only contains "sid"', () => {
    const rec = withExtra({
      resourceType: 'Fetch',
      response: { status: 403, statusText: 'Forbidden', headers: {} },
      cookiesSent: [sent('sidebar_state', ['DomainMismatch'])],
    });
    expect(withheld(rec)).toHaveLength(0);
  });

  it('is critical when a login cookie is kept back from a page', () => {
    const rec = withExtra({
      resourceType: 'Document',
      cookiesSent: [sent('session_id', ['SameSiteStrict'])],
    });
    expect(withheld(rec).map((f) => f.severity)).toEqual(['critical']);
  });

  it('reports the policy reason when a scope reason comes first', () => {
    const rec = withExtra({
      resourceType: 'Document',
      cookiesSent: [sent('session_id', ['NotOnPath', 'SameSiteStrict'])],
    });
    const [finding] = withheld(rec);
    expect(finding?.id).toContain('SameSiteStrict');
    expect(finding?.evidence).not.toContain('SameSiteStrict');
  });
});

describe('looksLikeSessionCookie', () => {
  it('matches login cookies by whole words', () => {
    for (const name of [
      'sid',
      'SID',
      '__Secure-3PSID',
      'connect.sid',
      'PHPSESSID',
      'auth_token',
      'sessionId',
    ]) {
      expect(looksLikeSessionCookie(name), name).toBe(true);
    }
    for (const name of ['sidebar_state', 'author', 'XSRF-TOKEN', 'csrftoken', 'theme']) {
      expect(looksLikeSessionCookie(name), name).toBe(false);
    }
  });

  it('prefers a policy reason over a scope reason', () => {
    expect(withheldReason({ blockedReasons: ['NotOnPath', 'SameSiteStrict'] })).toBe(
      'SameSiteStrict',
    );
    expect(withheldReason({ blockedReasons: ['DomainMismatch'] })).toBeUndefined();
  });
});
