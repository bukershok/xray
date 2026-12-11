/** Stage labels shared by every kind of flow, so the interface can line them up. */
export const STAGE = {
  ask: 'App asks the login provider',
  signIn: 'You sign in',
  answer: 'Provider sends the answer back',
  swap: 'App swaps the code for tokens',
  renew: 'App renews its tokens',
  tokens: 'App asks for tokens',
} as const;

export const SAML_SUCCESS = 'urn:oasis:names:tc:SAML:2.0:status:Success';

/** The last part of a SAML status, e.g. "Success" or "AuthnFailed". */
export function shortStatus(code: string | undefined): string | undefined {
  return code?.split(':').pop();
}

/** Hosts where plain http is normal: the person's own machine. */
export const LOCAL_HOSTS = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/;

/** Parameters that carry the answer of a login provider. Their values are always secret. */
export const ANSWER_PARAMS = ['code', 'id_token', 'access_token'] as const;

export function yesNo(value: boolean): string {
  return value ? 'yes' : 'no';
}

export function times(count: number): string {
  return count === 1 ? 'once' : `${count} times`;
}
