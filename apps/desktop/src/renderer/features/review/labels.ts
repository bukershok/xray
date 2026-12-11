import type { SiteRole, StepKind } from '@xray/core';

export const KIND_LABEL: Record<StepKind, string> = {
  open: 'Open page',
  redirect: 'Redirect',
  'saml-request': 'SAML request',
  'saml-response': 'SAML response',
  'oauth-request': 'OAuth login',
  'login-result': 'Login result',
  'sign-in': 'Sign in',
  form: 'Form',
  call: 'API call',
};

export const ROLE_LABEL: Record<SiteRole, string> = {
  app: 'App',
  login: 'Login provider',
  other: 'Other site',
};

export const SEVERITY_LABEL = { critical: 'Problem', warning: 'Warning', pass: 'Passed' } as const;

/** Chrome's initiator types, in words. */
export function initiatorLabel(type: string): string {
  const map: Record<string, string> = {
    parser: 'The page itself (HTML)',
    script: 'A script on the page',
    preload: 'The browser, loading ahead',
    preflight: 'The browser, checking CORS first',
    other: 'The browser (address bar, redirect or form)',
  };
  return map[type] ?? type;
}
