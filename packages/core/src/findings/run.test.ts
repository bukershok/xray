import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { analyze } from './run';

describe('analyze', () => {
  it('picks the withheld cookie as the diagnosis, not the loop it causes', () => {
    const a = analyze(loadFixture('saml-loop-staging'));
    expect(a.diagnosis?.ruleId).toBe('cookie-withheld');
    expect(a.counts.critical).toBeGreaterThanOrEqual(2);
  });

  it('blames the cookie on the wrong host when the app never receives it', () => {
    const a = analyze(loadFixture('sso-subdomain-broken'));
    expect(a.diagnosis?.title).toBe('The auth_session cookie never reaches app.acme.test:4103');
    expect(a.diagnosis?.confidence).toBe('likely');
    expect(a.diagnosis?.explanation).toMatch(/belongs to auth\.acme\.test/);
    const scoped = a.findings.filter((f) => f.ruleId === 'cookie-withheld');
    expect(scoped.map((f) => f.title)).toEqual([a.diagnosis?.title]);
  });

  it('has no problems for a working sign-in across two hosts of one site', () => {
    const a = analyze(loadFixture('sso-subdomain-working'));
    expect(a.counts.critical).toBe(0);
    // The lab signs in over plain http on acme.test, so the only warning is the password.
    const warnings = a.findings.filter((f) => f.severity === 'warning');
    expect(warnings.map((f) => f.ruleId)).toEqual(['password-over-http']);
  });

  it('finds only the missing Secure attribute and HSTS on the legacy https page', () => {
    const a = analyze(loadFixture('tls-legacy-page'));
    expect(a.diagnosis).toBeUndefined();
    const warnings = a.findings.filter((f) => f.severity === 'warning');
    expect(warnings.map((f) => f.ruleId).sort()).toEqual([
      'login-cookie-not-secure',
      'missing-hsts',
    ]);
  });

  it('has no critical findings for the working login', () => {
    const a = analyze(loadFixture('saml-prod-working'));
    expect(a.diagnosis).toBeUndefined();
    expect(a.counts.pass).toBeGreaterThan(0);
    // Its password goes to 127.0.0.1 over http: loopback, so no password-over-http warning.
    expect(a.counts.warning).toBe(0);
  });
});
