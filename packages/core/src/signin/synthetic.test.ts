import { expect, it } from 'vitest';
import { fakeRecording, reportFor } from './fake-session';
import { analyze } from '../findings';
import { toShareFile } from '../share';
import { STAGE } from './labels';
import {
  auth0Pkce,
  auth0WithGoogle,
  implicitFlow,
  noSignIn,
  oktaSaml,
  passwordForm,
  refusedSignIn,
} from './scenarios';
import type { SignInFlow } from './types';

function fact(flow: SignInFlow | undefined, label: string): string | undefined {
  return flow?.facts.find((f) => f.label === label)?.value;
}

function tones(flow: SignInFlow | undefined, tone: string): string[] {
  return (flow?.notes ?? []).filter((n) => n.tone === tone).map((n) => n.text);
}

it('explains OpenID Connect with PKCE run by Auth0', () => {
  const recording = auth0Pkce();
  const { flows, vendors } = reportFor(recording);
  expect(flows).toHaveLength(1);
  const flow = flows[0];
  expect(flow?.protocol).toBe('oidc');
  expect(flow?.title).toBe('OpenID Connect: authorization code flow with PKCE');
  expect(flow?.vendor?.id).toBe('auth0');
  expect(flow?.appHost).toBe('shop.example.com');
  expect(flow?.providerHost).toBe('acme.us.auth0.com');
  expect(flow?.stages.map((s) => s.label)).toEqual([
    STAGE.ask,
    STAGE.signIn,
    STAGE.answer,
    STAGE.swap,
  ]);
  const ids = recording.exchanges.map((ex) => ex.id);
  expect(flow?.stages[0]?.exchangeIds).toEqual([ids[1]]);
  expect(flow?.stages[2]?.exchangeIds).toEqual([ids[5]]);
  expect(flow?.stages[3]?.exchangeIds).toEqual([ids[6]]);
  expect(fact(flow, 'Client id')).toBe('shopClient42');
  expect(fact(flow, 'PKCE')).toBe('yes (S256)');
  expect(fact(flow, 'Nonce present')).toBe('yes');
  expect(fact(flow, 'Client authentication')).toBe('none (public client)');
  expect(tones(flow, 'bad')).toEqual([]);
  expect(tones(flow, 'warn')).toEqual([]);
  expect(tones(flow, 'good').some((t) => t.includes('PKCE'))).toBe(true);
  expect(vendors.map((v) => v.id)).toEqual(['auth0']);
  expect(vendors[0]?.hosts).toEqual(['acme.us.auth0.com']);
});

it('keeps a Google hop inside Auth0 as its own flow', () => {
  const { flows, vendors } = reportFor(auth0WithGoogle());
  expect(flows.map((f) => f.vendor?.id)).toEqual(['auth0', 'google']);
  expect(flows[1]?.appHost).toBe('acme.us.auth0.com');
  expect(flows[1]?.stages.map((s) => s.label)).toEqual([STAGE.ask, STAGE.signIn, STAGE.answer]);
  expect(flows[0]?.stages.map((s) => s.label)).toEqual([STAGE.ask, STAGE.answer]);
  expect(vendors.map((v) => v.id).sort()).toEqual(['auth0', 'google']);
});

it('flags the implicit flow and tokens after "#"', () => {
  const recording = implicitFlow();
  const flow = reportFor(recording).flows[0];
  expect(flow?.protocol).toBe('oidc');
  expect(flow?.title).toContain('implicit flow');
  expect(flow?.vendor).toBeUndefined();
  expect(tones(flow, 'bad').some((t) => t.includes('implicit'))).toBe(true);
  expect(tones(flow, 'warn').some((t) => t.includes('"#"'))).toBe(true);
  const answer = flow?.stages.find((s) => s.label === STAGE.answer);
  expect(answer?.exchangeIds).toEqual([recording.exchanges[1]?.id]);
  expect(fact(flow, 'Answer carries')).toBe('an access token and an ID token');
});

it('explains SAML run by Okta', () => {
  const { flows, vendors } = reportFor(oktaSaml());
  expect(flows).toHaveLength(1);
  const flow = flows[0];
  expect(flow?.protocol).toBe('saml');
  expect(flow?.title).toBe('SAML 2.0: redirect, then POST back to the app');
  expect(flow?.vendor).toEqual({ id: 'okta', name: 'Okta', evidence: 'host acme.okta.com' });
  expect(flow?.stages.map((s) => s.label)).toEqual([STAGE.ask, STAGE.signIn, STAGE.answer]);
  expect(flow?.stages[1]?.exchangeIds).toHaveLength(2);
  expect(fact(flow, 'SAML issuer (the app)')).toBe('https://shop.example.com/saml');
  expect(fact(flow, 'ACS address')).toBe('shop.example.com/saml/acs');
  expect(fact(flow, 'RelayState present')).toBe('yes');
  expect(tones(flow, 'bad')).toEqual([]);
  expect(vendors.map((v) => v.id)).toEqual(['okta']);
});

it('explains a password form on the site itself', () => {
  const recording = passwordForm();
  const { flows, vendors } = reportFor(recording);
  expect(flows).toHaveLength(1);
  const flow = flows[0];
  expect(flow?.protocol).toBe('password');
  expect(flow?.title).toBe('Password form on shop.example.com');
  expect(flow?.appHost).toBe('shop.example.com');
  expect(flow?.stages).toHaveLength(1);
  // The home page and the search form are browsing, not part of the sign-in.
  expect(flow?.stages[0]?.exchangeIds).toEqual(recording.exchanges.slice(2, 4).map((e) => e.id));
  expect(fact(flow, 'Password sent')).toBe('1');
  expect(fact(flow, 'Login address')).toBe('shop.example.com/login');
  expect(tones(flow, 'good')[0]).toContain('https');
  expect(flow?.notes.some((n) => n.text.includes('shop_session'))).toBe(true);
  expect(vendors).toEqual([]);
});

it('finds nothing in a session without a sign-in, even with a coupon "code"', () => {
  expect(reportFor(noSignIn())).toEqual({ flows: [], vendors: [] });
});

it('reports an error answer and a missing state', () => {
  const flow = reportFor(refusedSignIn()).flows[0];
  expect(flow?.protocol).toBe('oauth2');
  expect(fact(flow, 'Answer carries')).toBe('an error ("access_denied")');
  expect(tones(flow, 'bad').some((t) => t.includes('access_denied'))).toBe(true);
  expect(tones(flow, 'warn').some((t) => t.includes('No state'))).toBe(true);
  expect(tones(flow, 'warn').some((t) => t.includes('No PKCE'))).toBe(true);
});

it('finds a sign-in form whose fields use short names, like acct and pw', () => {
  const site = 'https://forum.example.com';
  const recording = fakeRecording([
    { url: `${site}/login` },
    {
      url: `${site}/login`,
      postData: 'goto=news&acct=planted-user-7&pw=planted-pass-7%24',
      redirectTo: `${site}/news`,
      sets: ['user'],
    },
    { url: `${site}/news`, hop: true },
  ]);
  const flow = reportFor(recording).flows[0];
  expect(flow?.protocol).toBe('password');
  expect(fact(flow, 'Password sent')).toBe('1');
  expect(analyze(recording).story.steps[1]?.title).toMatch(/sent your password/);
  const shared = toShareFile(recording).text;
  expect(shared).not.toContain('planted-user-7');
  expect(shared).not.toContain('planted-pass-7');
});
