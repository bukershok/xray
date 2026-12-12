import type { StepKind } from '@xray/core';
import { KIND_LABEL } from './labels';

// One sentence per sign-in step kind, for people learning how a login works. Steps that are
// not part of signing in have no sentence.
const EXPLAIN: Partial<Record<StepKind, string>> = {
  'saml-request':
    'The app sends your browser to the login provider with a note that asks who you are.',
  'saml-response':
    'The login provider sends a signed answer back through your browser to say who you are.',
  'oauth-request':
    'The app sends your browser to the login provider, saying which app it is and what it needs.',
  'login-result':
    'The login provider sends your browser back to the app with the result, often a short code.',
  'sign-in': 'Your browser sent the password you typed to this site.',
};

/** "SAML request: the app sends ...", or nothing for steps that are not part of signing in. */
export function teachingCaption(kind: StepKind): string | undefined {
  const sentence = EXPLAIN[kind];
  return sentence && `${KIND_LABEL[kind]}: ${sentence}`;
}
