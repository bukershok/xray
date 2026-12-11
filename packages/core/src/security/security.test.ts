import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { securityReport } from './index';

describe('securityReport', () => {
  it('tells how an HTTPS connection was encrypted, from a real handshake', () => {
    const { hosts } = securityReport(loadFixture('tls-secure-page'));
    const [secure] = hosts;
    expect(secure?.host).toBe('secure.acme.test:4443');
    expect(secure?.tls?.protocol).toBe('TLS 1.3');
    expect(secure?.tls?.keyExchangeGroup).toBe('X25519MLKEM768');
    expect(secure?.keyExchangeText).toContain('Diffie-Hellman');
    expect(secure?.certificate?.selfSigned).toBe(true);
    expect(secure?.handshakes).toHaveLength(1);
    expect(secure?.requests).toBe(2);
    expect(secure?.notes.map((n) => n.tone)).toEqual(expect.arrayContaining(['good', 'warn']));
  });

  it('follows one token from storage to the API it was sent to', () => {
    const { tokens } = securityReport(loadFixture('tls-secure-page'));
    const jwt = tokens.find((t) => t.kind === 'jwt');
    expect(jwt?.issuer).toBe('https://secure.acme.test');
    expect(jwt?.seen.map((s) => s.place).sort()).toEqual(['header', 'storage']);
  });

  it('lists each cookie with who set it and where it went', () => {
    const { cookies } = securityReport(loadFixture('tls-secure-page'));
    const session = cookies.find((c) => c.name === 'secure_session');
    expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', login: true });
    expect(session?.setByHost).toBe('secure.acme.test:4443');
    expect(session?.sentTo).toEqual(['secure.acme.test:4443']);
  });

  it('marks plain HTTP to another computer as not encrypted, but not this computer', () => {
    const rec = loadFixture('saml-prod-working');
    const local = securityReport(rec).hosts;
    expect(local.every((h) => !h.encrypted)).toBe(true);
    expect(local.flatMap((h) => h.notes)).toHaveLength(0);
    const remote = { ...rec, exchanges: [{ ...rec.exchanges[0]!, url: 'http://shop.example/' }] };
    expect(securityReport(remote).hosts[0]?.notes[0]?.tone).toBe('bad');
  });
});
