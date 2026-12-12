import { describe, expect, it } from 'vitest';
import { fakeRecording, reportFor, type FakeStep } from './fake-session';
import { VENDORS } from './vendors';

interface Row {
  vendor: string;
  step: FakeStep;
  likely?: boolean;
}

const ROWS: Row[] = [
  { vendor: 'auth0', step: { url: 'https://acme.eu.auth0.com/authorize' } },
  { vendor: 'auth0', step: { url: 'https://login.acme.com/u/login/identifier' }, likely: true },
  {
    vendor: 'auth0',
    step: { url: 'https://login.acme.com/', sends: ['auth0_compat'] },
    likely: true,
  },
  { vendor: 'okta', step: { url: 'https://acme.okta.com/oauth2/default/v1/authorize' } },
  { vendor: 'okta', step: { url: 'https://id.acme.com/oauth2/default/v1/token' }, likely: true },
  {
    vendor: 'microsoft-entra',
    step: { url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize' },
  },
  {
    vendor: 'microsoft-entra',
    step: { url: 'https://acme.b2clogin.com/acme.onmicrosoft.com/oauth2/v2.0/authorize' },
  },
  { vendor: 'google', step: { url: 'https://accounts.google.com/o/oauth2/v2/auth' } },
  { vendor: 'aws-cognito', step: { url: 'https://acme.auth.eu-west-1.amazoncognito.com/login' } },
  {
    vendor: 'aws-cognito',
    step: { url: 'https://cognito-idp.us-east-1.amazonaws.com/', resourceType: 'Fetch' },
  },
  {
    vendor: 'keycloak',
    step: { url: 'https://sso.acme.com/realms/main/protocol/openid-connect/auth' },
    likely: true,
  },
  {
    vendor: 'keycloak',
    step: { url: 'https://sso.acme.com/', sets: ['KEYCLOAK_IDENTITY'] },
    likely: true,
  },
  { vendor: 'ping-identity', step: { url: 'https://auth.pingone.eu/abc/as/authorize' } },
  {
    vendor: 'ping-identity',
    step: { url: 'https://fed.acme.com/as/authorization.oauth2' },
    likely: true,
  },
  { vendor: 'onelogin', step: { url: 'https://acme.onelogin.com/oidc/2/auth' } },
  {
    vendor: 'descope',
    step: { url: 'https://api.descope.com/v1/auth/otp/signin', resourceType: 'Fetch' },
  },
  {
    vendor: 'clerk',
    step: { url: 'https://happy-cat-12.clerk.accounts.dev/v1/client', resourceType: 'Fetch' },
  },
  { vendor: 'clerk', step: { url: 'https://clerk.acme.com/v1/client', resourceType: 'Fetch' } },
  {
    vendor: 'firebase-auth',
    step: {
      url: 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword',
      resourceType: 'Fetch',
    },
  },
  {
    vendor: 'firebase-auth',
    step: { url: 'https://acme.firebaseapp.com/__/auth/handler' },
    likely: true,
  },
  {
    vendor: 'supabase-auth',
    step: { url: 'https://abcd.supabase.co/auth/v1/token', resourceType: 'Fetch' },
  },
  {
    vendor: 'supabase-auth',
    step: { url: 'https://app.acme.com/', sends: ['sb-abcd-auth-token'] },
    likely: true,
  },
  { vendor: 'duo', step: { url: 'https://api-1234abcd.duosecurity.com/frame/v4/auth/prompt' } },
  { vendor: 'github', step: { url: 'https://github.com/login/oauth/authorize' } },
  { vendor: 'apple', step: { url: 'https://appleid.apple.com/auth/authorize' } },
  { vendor: 'facebook', step: { url: 'https://www.facebook.com/v19.0/dialog/oauth' } },
  { vendor: 'jumpcloud', step: { url: 'https://sso.jumpcloud.com/saml2/acme' } },
  {
    vendor: 'descope',
    step: { url: 'https://auth.acme.com/v1/auth/webauthn/signin/start', resourceType: 'Fetch' },
    likely: true,
  },
  {
    vendor: 'hanko',
    step: { url: 'https://passkeys.hanko.io/t-1/login/initialize', resourceType: 'Fetch' },
  },
  {
    vendor: 'corbado',
    step: {
      url: 'https://pro-123.frontendapi.corbado.io/v2/auth/passkey/login/start',
      resourceType: 'Fetch',
    },
  },
  { vendor: 'passage', step: { url: 'https://auth.passage.id/v1/apps/abc/login/webauthn/start' } },
  {
    vendor: 'stytch',
    step: { url: 'https://test.stytch.com/v1/webauthn/authenticate/start', resourceType: 'Fetch' },
  },
  {
    vendor: 'stytch',
    step: {
      url: 'https://login.acme.com/sdk/v1/webauthn/authenticate/start',
      resourceType: 'Fetch',
    },
    likely: true,
  },
];

/** Visits that must not name a vendor: marketing sites, trackers and generic cookies. */
const NOT_A_SIGN_IN: FakeStep[] = [
  { url: 'https://www.okta.com/pricing' },
  { url: 'https://www.auth0.com/' },
  { url: 'https://www.hanko.io/blog/passkeys' },
  { url: 'https://docs.hanko.io/passkey-api/js-sdk' },
  { url: 'https://www.corbado.com/blog/passkeys' },
  { url: 'https://stytch.com/docs/webauthn' },
  { url: 'https://github.com/explore' },
  { url: 'https://www.facebook.com/tr?id=1', resourceType: 'Image' },
  { url: 'https://evilokta.com/oauth2/x' },
  { url: 'https://fonts.googleapis.com/css2', resourceType: 'Stylesheet' },
  { url: 'https://app.acme.com/', sends: ['sid', 'JSESSIONID', '__session'] },
];

describe('login vendor fingerprints', () => {
  it.each(ROWS)('$vendor is recognised from $step.url', ({ vendor, step, likely }) => {
    const { vendors } = reportFor(fakeRecording([step]));
    expect(vendors.map((v) => v.id)).toEqual([vendor]);
    expect(vendors[0]?.evidence.startsWith('likely')).toBe(!!likely);
  });

  it('every registered vendor has a test row', () => {
    const tested = new Set(ROWS.map((r) => r.vendor));
    expect(VENDORS.filter((v) => !tested.has(v.id)).map((v) => v.id)).toEqual([]);
  });

  it('vendor ids are unique', () => {
    expect(new Set(VENDORS.map((v) => v.id)).size).toBe(VENDORS.length);
  });

  it.each(NOT_A_SIGN_IN)('$url names no vendor', (step) => {
    expect(reportFor(fakeRecording([step])).vendors).toEqual([]);
  });

  it('quotes cookie names but never their values', () => {
    const { vendors } = reportFor(fakeRecording([ROWS[2]!.step]));
    expect(vendors[0]?.evidence).toBe('likely: cookie auth0_compat');
    expect(JSON.stringify(vendors)).not.toContain('cookie-value');
  });
});
