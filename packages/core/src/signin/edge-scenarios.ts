// Test support: synthetic sessions for less common sign-in shapes. Secret values carry the word
// "planted" so the canary test can prove they never reach the report.
import type { Recording } from '../model';
import { fakeRecording } from './fake-session';

const APP = 'https://notes.example.com';
const COGNITO = 'https://notes.auth.eu-west-1.amazoncognito.com';

function query(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString();
}

/** Cognito's hosted login page repeats the request's parameters in its own address. */
export function cognitoHostedLogin(): Recording {
  const ask = query({
    client_id: 'notesClient',
    response_type: 'code',
    scope: 'openid',
    redirect_uri: `${APP}/callback`,
    state: 'planted-state-6',
  });
  const back = `${APP}/callback?code=planted-code-6&state=planted-state-6`;
  return fakeRecording([
    { url: `${COGNITO}/oauth2/authorize?${ask}`, redirectTo: `${COGNITO}/login?${ask}` },
    { url: `${COGNITO}/login?${ask}`, hop: true },
    {
      url: `${COGNITO}/login?${ask}`,
      postData: 'username=dana&password=planted-password-6',
      redirectTo: back,
      sets: ['cognito'],
    },
    { url: back, hop: true },
  ]);
}

/** The provider posts the answer back in a form (response_mode=form_post). */
export function formPostAnswer(): Recording {
  const ask = query({
    client_id: 'notesClient',
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'openid',
    redirect_uri: `${APP}/signin-oidc`,
    state: 'planted-state-7',
    nonce: 'planted-nonce-7',
  });
  return fakeRecording([
    { url: `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${ask}` },
    { url: `${APP}/signin-oidc`, postData: 'code=planted-code-7&state=planted-state-7' },
  ]);
}

/** A page that asks for tokens itself, with the app's secret and your password. */
export function secretInBrowser(): Recording {
  return fakeRecording([
    {
      url: 'https://idp.example.net/oauth/token',
      resourceType: 'Fetch',
      postData: query({
        grant_type: 'password',
        username: 'dana',
        password: 'planted-password-8',
        client_id: 'notesClient',
        client_secret: 'planted-secret-8',
      }),
    },
  ]);
}

export const EDGE_SCENARIOS = { cognitoHostedLogin, formPostAnswer, secretInBrowser };
