import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { listPageHeaders } from './headers';
import { securityReport } from './index';
import { partyOf } from '../sites';

describe('listPageHeaders', () => {
  it('finds HSTS on an HTTPS page and says which headers are missing', () => {
    const [page, ...rest] = listPageHeaders(loadFixture('tls-secure-page'));
    expect(rest).toHaveLength(0);
    expect(page?.page).toBe('secure.acme.test:4443/');
    expect(page?.encrypted).toBe(true);
    const hsts = page?.checks.find((c) => c.id === 'hsts');
    expect(hsts?.state).toBe('present');
    expect(hsts?.value).toMatch(/max-age=/);
    expect(page?.missing).toContain('csp');
    expect(page?.missing).not.toContain('hsts');
  });

  it('lists only shown pages of the site itself, never redirects or the login provider', () => {
    const pages = listPageHeaders(loadFixture('saml-prod-working'));
    expect(pages.map((p) => p.page)).toEqual(['localhost:4101/dashboard']);
    // HSTS does nothing on plain HTTP, so it is not counted as missing there.
    expect(pages[0]?.checks.find((c) => c.id === 'hsts')?.state).toBe('not-needed');
    expect(pages[0]?.missing).not.toContain('hsts');
  });

  it('never keeps the query of a page address, where tokens can hide', () => {
    const pages = listPageHeaders(loadFixture('token-in-url'));
    expect(pages.map((p) => p.page)).toEqual(['localhost:4100/callback']);
    expect(JSON.stringify(pages)).not.toContain('access_token');
  });
});

describe('partyOf', () => {
  it('counts sub-domains of the start site as its own, and other hosts as third party', () => {
    const start = 'http://app.acme.test:4103/portal-ok';
    expect(partyOf('auth.acme.test:4103', start)).toBe('first');
    expect(partyOf('.acme.test', start)).toBe('first');
    expect(partyOf('wss://app.acme.test/socket', start)).toBe('first');
    expect(partyOf('127.0.0.1:4200', 'http://localhost:4100/')).toBe('third');
  });

  it('marks the login provider of a SAML lab as another site', () => {
    const { hosts } = securityReport(loadFixture('saml-prod-working'));
    expect(hosts.map((h) => [h.host, h.party])).toEqual([
      ['localhost:4101', 'first'],
      ['127.0.0.1:4200', 'third'],
    ]);
  });
});

describe('security overview', () => {
  it('sums up the encryption and the missing headers of an HTTPS page', () => {
    const { overview } = securityReport(loadFixture('tls-secure-page'));
    const texts = overview.map((l) => l.text);
    expect(texts).toContain(
      'The encrypted server used TLS 1.3. It agreed the key with post-quantum Diffie-Hellman (X25519MLKEM768).',
    );
    const headers = overview.find((l) => l.part === 'headers');
    expect(headers?.tone).toBe('warn');
    expect(headers?.text).toMatch(/^1 page lacks security headers, such as /);
    // Problems come before plain facts.
    expect(overview[0]?.tone).toBe('warn');
  });

  it('flags a token sent in a web address and links to the step', () => {
    const { overview } = securityReport(loadFixture('token-in-url'));
    const line = overview.find((l) => l.part === 'tokens');
    expect(line).toMatchObject({ tone: 'bad' });
    expect(line?.exchangeId).toBeDefined();
    expect(overview[0]).toBe(line);
  });

  it('flags a token saved in local storage', () => {
    const { overview } = securityReport(loadFixture('storage-demo'));
    expect(overview.find((l) => l.part === 'storage')?.text).toMatch(/saved in local storage/);
  });

  it('stays quiet about tokens and encryption on a plain lab page on this computer', () => {
    const { overview } = securityReport(loadFixture('cors-missing-header'));
    expect(overview.some((l) => l.tone === 'bad')).toBe(false);
    expect(overview.find((l) => l.part === 'connections')?.text).toBe(
      'All traffic stayed on this computer.',
    );
  });
});
