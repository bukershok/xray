/**
 * Plain names for well-known sign-in fields (OAuth, OpenID Connect, SAML), shown in "What you
 * sent". Keys are lower case. Only the label changes here: whether a value is hidden is still
 * decided by the masking rules.
 */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  samlrequest: 'SAML message (sign-in request)',
  samlresponse: 'SAML message (sign-in answer)',
  relaystate: 'Return address (SAML)',
  code: 'Sign-in code',
  state: 'Anti-forgery value',
  nonce: 'Replay guard (nonce)',
  code_verifier: 'PKCE secret',
  code_challenge: 'PKCE check value',
  code_challenge_method: 'PKCE method',
  grant_type: 'Kind of token request',
  redirect_uri: 'Return address',
  client_id: 'App ID (client)',
  client_secret: 'App password (client secret)',
  response_type: 'What the app asks for',
  scope: 'Permissions asked for',
};

/** A plain name for a known sign-in field, or undefined for any other field. */
export function fieldLabel(name: string): string | undefined {
  return FIELD_LABELS[name.toLowerCase()];
}
