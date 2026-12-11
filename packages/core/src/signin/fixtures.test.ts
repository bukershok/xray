import { expect, it } from 'vitest';
import { FIXTURES, loadFixture, type FixtureName } from '../../test/fixtures';
import { buildStory } from '../story';
import { detectSignIn } from './detect';
import { STAGE } from './labels';
import type { SignInReport } from './types';

function report(name: FixtureName): SignInReport {
  const recording = loadFixture(name);
  return detectSignIn(recording, buildStory(recording));
}

function badNotes(r: SignInReport): string[] {
  return r.flows.flatMap((f) => f.notes.filter((n) => n.tone === 'bad').map((n) => n.text));
}

const SAML_FIXTURES = ['saml-loop-staging', 'saml-prod-working', 'saml-bad-response'] as const;
const NO_SIGN_IN = [
  'cors-missing-header',
  'storage-demo',
  'expired-token',
  'server-error',
] as const;

it.each(SAML_FIXTURES)('%s is one SAML flow, and the login form is its sign-in stage', (name) => {
  const { flows } = report(name);
  expect(flows.map((f) => f.protocol)).toEqual(['saml']);
  expect(flows[0]?.providerHost).toBe('127.0.0.1:4200');
  expect(flows[0]?.stages.map((s) => s.label)).toEqual([STAGE.ask, STAGE.signIn, STAGE.answer]);
});

it.each(NO_SIGN_IN)('%s has no sign-in', (name) => {
  expect(report(name).flows).toEqual([]);
});

it.each(FIXTURES)('%s names no vendor: the lab runs on its own hosts', (name) => {
  expect(report(name).vendors).toEqual([]);
});

it.each(FIXTURES)('%s links stages only to exchanges of the recording', (name) => {
  const ids = new Set(loadFixture(name).exchanges.map((ex) => ex.id));
  const linked = report(name).flows.flatMap((f) => f.stages.flatMap((s) => s.exchangeIds));
  expect(linked.every((id) => ids.has(id))).toBe(true);
});

it('saml-prod-working has no problems and shows the key facts', () => {
  const r = report('saml-prod-working');
  expect(badNotes(r)).toEqual([]);
  const facts = Object.fromEntries(r.flows[0]!.facts.map((f) => [f.label, f.value]));
  expect(facts).toMatchObject({
    'SAML issuer (the app)': 'acme-prod',
    'ACS address': 'localhost:4101/saml/acs',
    'Request binding': 'redirect',
    'Response status': 'Success',
    'Response signed': 'yes',
  });
});

it('saml-bad-response is expired and sent to the wrong address', () => {
  const bad = badNotes(report('saml-bad-response'));
  expect(bad).toHaveLength(2);
  expect(bad.some((t) => t.includes('expired'))).toBe(true);
  expect(bad.some((t) => t.includes('old-acs'))).toBe(true);
});

it('saml-loop-staging keeps all four rounds in one flow and calls out the loop', () => {
  const flow = report('saml-loop-staging').flows[0];
  expect(flow?.stages[0]?.exchangeIds).toHaveLength(4);
  expect(flow?.stages[2]?.exchangeIds).toHaveLength(4);
  expect(flow?.notes[0]).toMatchObject({ tone: 'bad' });
  expect(flow?.notes[0]?.text).toMatch(/loop \(\d+ times, as in the story\)/);
});

it('sso-subdomain-working is a password form, then a code back to the app (likely OAuth)', () => {
  const recording = loadFixture('sso-subdomain-working');
  const flow = detectSignIn(recording, buildStory(recording)).flows[0];
  expect(flow?.protocol).toBe('oauth2');
  expect(flow?.title).toContain('Likely');
  expect(flow?.appHost).toBe('app.acme.test:4103');
  expect(flow?.providerHost).toBe('auth.acme.test:4103');
  expect(flow?.stages.map((s) => s.label)).toEqual([STAGE.signIn, STAGE.answer]);
  const callback = recording.exchanges.find((ex) => ex.url.includes('code='));
  expect(flow?.stages[1]?.exchangeIds).toEqual([callback?.id]);
  expect(flow?.stages[0]?.explanation).toContain('2 times');
  expect(flow?.notes.some((n) => n.text.includes('loop'))).toBe(false);
});

it('sso-subdomain-broken is one flow caught in a loop', () => {
  const { flows } = report('sso-subdomain-broken');
  expect(flows).toHaveLength(1);
  expect(flows[0]?.stages[1]?.exchangeIds).toHaveLength(4);
  expect(flows[0]?.notes[0]?.text).toContain('loop');
});

it('token-in-url warns about a token in the address', () => {
  const { flows } = report('token-in-url');
  expect(flows.map((f) => f.protocol)).toEqual(['oauth2']);
  expect(flows[0]?.title).toContain('likely implicit flow');
  expect(badNotes(report('token-in-url'))[0]).toContain('in the address');
});
