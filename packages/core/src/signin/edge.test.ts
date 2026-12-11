import { expect, it } from 'vitest';
import { cognitoHostedLogin, formPostAnswer, secretInBrowser } from './edge-scenarios';
import { reportFor } from './fake-session';
import { STAGE } from './labels';

it('does not count a login page that repeats the request as a second round', () => {
  const flow = reportFor(cognitoHostedLogin()).flows[0];
  expect(flow?.vendor?.id).toBe('aws-cognito');
  const ask = flow?.stages.find((s) => s.label === STAGE.ask);
  expect(ask?.explanation).not.toContain('times');
  const signIn = flow?.stages.find((s) => s.label === STAGE.signIn);
  expect(signIn?.explanation).toContain('once');
});

it('explains an answer posted back in a form', () => {
  const flow = reportFor(formPostAnswer()).flows[0];
  expect(flow?.vendor?.id).toBe('microsoft-entra');
  expect(flow?.facts).toContainEqual({ label: 'Response mode', value: 'form_post' });
  const answer = flow?.stages.find((s) => s.label === STAGE.answer);
  expect(answer?.explanation).toContain('in a form post');
});

it('flags a client secret and the password grant sent from the browser', () => {
  const flow = reportFor(secretInBrowser()).flows[0];
  expect(flow?.title).toBe('OAuth 2.0: token request (grant type password)');
  expect(flow?.stages.map((s) => s.label)).toEqual([STAGE.tokens]);
  const bad = (flow?.notes ?? []).filter((n) => n.tone === 'bad').map((n) => n.text);
  expect(bad.some((t) => t.includes('client secret'))).toBe(true);
  expect(bad.some((t) => t.includes('password grant'))).toBe(true);
  expect(flow?.facts).toContainEqual({
    label: 'Client authentication',
    value: 'client secret in the body',
  });
});
