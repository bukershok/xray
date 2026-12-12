// Plain words for the values of a difference, so the compare screen can show them as they are.
import type { ApiAuth } from '../apis';
import type { SignInProtocol } from '../signin';

export const PROTOCOL_WORDS: Record<SignInProtocol, string> = {
  saml: 'SAML',
  oidc: 'OpenID Connect',
  oauth2: 'OAuth 2.0',
  password: 'Password form',
  passkey: 'Passkey (WebAuthn)',
  unknown: 'Not known',
};

export const AUTH_WORDS: Record<ApiAuth, string> = {
  'bearer-jwt': 'Bearer token (JWT)',
  bearer: 'Bearer token',
  cookie: 'Cookies',
  'api-key': 'API key',
  basic: 'Password (Basic)',
  none: 'Nothing',
};

/** Shown on the side where something did not happen or was not seen. */
export const NOT_SEEN = 'not seen';

export function yesNo(value: boolean): string {
  return value ? 'yes' : 'no';
}

export function times(count: number): string {
  return count === 1 ? 'once' : `${count} times`;
}
