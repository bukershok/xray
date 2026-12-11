// Test support: synthetic sessions for the sign-in tests. Secret values carry the word "planted"
// so the canary test can prove they never reach the report.
import type { Recording } from '../model';
import { fakeJwt, fakeRecording, samlRequestParam, samlResponseParam } from './fake-session';

const APP = 'https://shop.example.com';
const AUTH0 = 'https://acme.us.auth0.com';
const GOOGLE = 'https://accounts.google.com';
const OKTA = 'https://acme.okta.com';
const SECRET_PASSWORD = 'planted-password-1';
const AN_HOUR_LATER = '2099-01-01T00:00:00Z';

function authorizeQuery(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString();
}

const auth0Ask = authorizeQuery({
  client_id: 'shopClient42',
  response_type: 'code',
  scope: 'openid profile email',
  redirect_uri: `${APP}/callback`,
  state: 'planted-state-1',
  nonce: 'planted-nonce-1',
  code_challenge: 'planted-challenge-1',
  code_challenge_method: 'S256',
});

/** OpenID Connect, code flow with PKCE, run by Auth0, with the code swapped from the page. */
export function auth0Pkce(): Recording {
  const resume = `${AUTH0}/authorize/resume?state=planted-state-2`;
  return fakeRecording([
    { url: `${APP}/account`, redirectTo: `${AUTH0}/authorize?${auth0Ask}` },
    { url: `${AUTH0}/authorize?${auth0Ask}`, hop: true, redirectTo: `${AUTH0}/u/login` },
    { url: `${AUTH0}/u/login`, hop: true },
    {
      url: `${AUTH0}/u/login`,
      postData: `username=dana%40example.com&password=${SECRET_PASSWORD}`,
      redirectTo: resume,
      sets: ['auth0'],
    },
    {
      url: resume,
      hop: true,
      redirectTo: `${APP}/callback?code=planted-code-1&state=planted-state-1`,
    },
    { url: `${APP}/callback?code=planted-code-1&state=planted-state-1`, hop: true },
    {
      url: `${AUTH0}/oauth/token`,
      resourceType: 'Fetch',
      postData: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: 'shopClient42',
        code: 'planted-code-1',
        code_verifier: 'planted-verifier-1',
        redirect_uri: `${APP}/callback`,
      }),
    },
  ]);
}

/** Auth0 hands the sign-in on to Google: two flows, one inside the other. */
export function auth0WithGoogle(): Recording {
  const googleAsk = authorizeQuery({
    client_id: 'google-client.apps.googleusercontent.com',
    response_type: 'code',
    scope: 'openid email',
    redirect_uri: `${AUTH0}/login/callback`,
    state: 'planted-state-3',
  });
  const back = `${AUTH0}/login/callback?code=planted-code-2&state=planted-state-3`;
  const toApp = `${APP}/callback?code=planted-code-3&state=planted-state-1`;
  return fakeRecording([
    {
      url: `${AUTH0}/authorize?${auth0Ask}`,
      redirectTo: `${GOOGLE}/o/oauth2/v2/auth?${googleAsk}`,
    },
    { url: `${GOOGLE}/o/oauth2/v2/auth?${googleAsk}`, hop: true },
    {
      url: `${GOOGLE}/signin/challenge`,
      postData: `password=${SECRET_PASSWORD}`,
      redirectTo: back,
    },
    { url: back, hop: true, redirectTo: toApp },
    { url: toApp, hop: true },
  ]);
}

/** OpenID Connect implicit flow: tokens come back after "#". */
export function implicitFlow(): Recording {
  const ask = authorizeQuery({
    client_id: 'spa',
    response_type: 'id_token token',
    scope: 'openid',
    redirect_uri: 'https://spa.example.org/cb',
    state: 'planted-state-4',
    nonce: 'planted-nonce-4',
  });
  const token = fakeJwt({ sub: 'planted-subject', nonce: 'planted-nonce-4' });
  return fakeRecording([
    {
      url: `https://login.example-idp.net/authorize?${ask}`,
      // The next request never carries the "#" part; only the Location header keeps it.
      redirectTo: 'https://spa.example.org/cb',
      location: `https://spa.example.org/cb#access_token=planted-access-4&id_token=${token}&state=planted-state-4`,
    },
    { url: 'https://spa.example.org/cb', hop: true },
  ]);
}

/** SAML run by Okta: redirect binding out, POST back to the app's ACS address. */
export function oktaSaml(): Recording {
  const sso = `${OKTA}/app/acme_shop/exk1abcd/sso/saml`;
  const request = samlRequestParam('https://shop.example.com/saml', `${APP}/saml/acs`);
  const response = samlResponseParam({
    issuer: 'http://www.okta.com/exk1abcd',
    destination: `${APP}/saml/acs`,
    audience: 'https://shop.example.com/saml',
    notOnOrAfter: AN_HOUR_LATER,
    subject: 'planted-person@example.com',
  });
  return fakeRecording([
    { url: `${APP}/admin`, redirectTo: `${sso}?SAMLRequest=${request}&RelayState=planted-relay` },
    { url: `${sso}?SAMLRequest=${request}&RelayState=planted-relay`, hop: true },
    {
      url: `${OKTA}/api/v1/authn`,
      resourceType: 'XHR',
      postData: JSON.stringify({ username: 'dana', password: SECRET_PASSWORD }),
    },
    { url: sso },
    {
      url: `${APP}/saml/acs`,
      postData: `SAMLResponse=${response}&RelayState=planted-relay`,
      redirectTo: `${APP}/admin`,
      sets: ['shop_session'],
    },
    { url: `${APP}/admin`, hop: true },
  ]);
}

/** A login form on the shop's own site, after some browsing and a search form. */
export function passwordForm(): Recording {
  return fakeRecording([
    { url: `${APP}/` },
    { url: `${APP}/search`, postData: 'q=shoes' },
    { url: `${APP}/login` },
    {
      url: `${APP}/login`,
      postData: `email=dana%40example.com&password=${SECRET_PASSWORD}`,
      redirectTo: `${APP}/orders`,
      sets: ['shop_session'],
    },
    { url: `${APP}/orders`, hop: true },
  ]);
}

/** Browsing with a coupon "code" in the address: no sign-in at all. */
export function noSignIn(): Recording {
  return fakeRecording([
    { url: `${APP}/promo`, redirectTo: `${APP}/cart?code=SAVE10` },
    { url: `${APP}/cart?code=SAVE10`, hop: true },
    { url: `${APP}/api/cart`, resourceType: 'Fetch' },
    { url: 'https://www.facebook.com/tr?id=123', resourceType: 'Image' },
  ]);
}

/** The provider refused: the answer carries an error instead of a code. */
export function refusedSignIn(): Recording {
  const ask = authorizeQuery({
    client_id: 'shopClient42',
    response_type: 'code',
    redirect_uri: `${APP}/callback`,
  });
  const back = `${APP}/callback?error=access_denied&state=planted-state-5`;
  return fakeRecording([
    { url: `https://idp.example.net/oauth2/authorize?${ask}`, redirectTo: back },
    { url: back, hop: true },
  ]);
}

export const SCENARIOS = {
  auth0Pkce,
  auth0WithGoogle,
  implicitFlow,
  oktaSaml,
  passwordForm,
  noSignIn,
  refusedSignIn,
};
