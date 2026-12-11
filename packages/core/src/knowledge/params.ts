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

/** Form fields that hold a password. */
export const PASSWORD_FIELDS = /^(pass(word)?|pwd|passwd|secret)$/i;
