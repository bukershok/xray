/** Query or form parameters that carry a credential. */
export const TOKEN_PARAMS = new Set([
  'access_token',
  'id_token',
  'refresh_token',
  'token',
  'jwt',
  'apikey',
  'api_key',
  'key',
  'session',
  'sessionid',
  'session_id',
  'auth',
  'password',
  'client_secret',
  'assertion',
]);

/** Query parameters that tell a server where to send the browser next. Compared in lower case. */
export const REDIRECT_PARAMS = new Set([
  'redirect_uri',
  'redirect_url',
  'redirect',
  'return',
  'returnto',
  'return_to',
  'returnurl',
  'return_url',
  'next',
  'url',
  'continue',
  'goto',
]);

/**
 * Body fields of a sign-in answer that a login provider posts to the app (SAML, OpenID Connect
 * form_post). Such posts come from another site on purpose and are protected by the message itself.
 */
export const SIGN_IN_ANSWER_FIELDS = new Set([
  'SAMLResponse',
  'SAMLRequest',
  'id_token',
  'access_token',
  'code',
]);
