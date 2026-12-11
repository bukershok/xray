/** What a field's name says about its value. */
export type FieldClass = 'password' | 'token' | 'person' | 'safe' | 'unknown';

/**
 * Names of public parts of a login request. Their values are kept, because they are what people
 * debug (which client, which scope, where to return) and never a secret.
 */
const SAFE_NAMES = new Set([
  'response_type',
  'response_mode',
  'scope',
  'client_id',
  'redirect_uri',
  'post_logout_redirect_uri',
  'prompt',
  'grant_type',
  'code_challenge_method',
  'sigalg',
  'operationname',
  'error',
  'error_description',
]);

// Words are matched whole (after splitting snake_case, camelCase, dots and dashes), so "pin" does
// not match "shipping". Parts are matched anywhere, for names written as one word ("newpassword").
const PASSWORD_WORDS = new Set(['pass', 'pw', 'pwd', 'pin', 'otp', 'totp', 'mfa', 'cvv', 'cvc']);
const PASSWORD_PARTS = ['password', 'passwd', 'passcode', 'passphrase', 'secret'];

const TOKEN_WORDS = new Set([
  'token',
  'jwt',
  'key',
  'apikey',
  'auth',
  'session',
  'sessionid',
  'sid',
  'assertion',
  'code',
  'nonce',
  'signature',
  'sig',
  'credential',
  'credentials',
  'cookie',
  'bearer',
  'ticket',
  'csrf',
  'xsrf',
]);
const TOKEN_PARTS = ['token', 'apikey', 'session', 'credential', 'signature'];

const PERSON_WORDS = new Set([
  'user',
  'username',
  'login',
  'email',
  'mail',
  'phone',
  'mobile',
  'msisdn',
  'tel',
  'name',
  'firstname',
  'lastname',
  'fullname',
  'nickname',
  'identifier',
  'hint',
  'address',
  'card',
  'account',
  'acct',
  'ssn',
  'dob',
  'birthday',
  'birthdate',
  'iban',
  'upn',
  'sub',
  'oid',
]);
const PERSON_PARTS = ['email', 'username', 'phone', 'mobile', 'birth'];

function wordsOf(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function matches(name: string, words: Set<string>, parts: string[]): boolean {
  const lower = name.toLowerCase();
  return wordsOf(name).some((w) => words.has(w)) || parts.some((p) => lower.includes(p));
}

/** Sorts a query, form or JSON field by its name. Unknown names are judged by their value. */
export function classifyField(name: string): FieldClass {
  if (SAFE_NAMES.has(name.toLowerCase())) return 'safe';
  if (matches(name, PASSWORD_WORDS, PASSWORD_PARTS)) return 'password';
  if (matches(name, TOKEN_WORDS, TOKEN_PARTS)) return 'token';
  if (matches(name, PERSON_WORDS, PERSON_PARTS)) return 'person';
  return 'unknown';
}

// Card checks are secret, but sending one is a payment, not a sign-in.
const PAYMENT_SECRETS = new Set(['cvv', 'cvc']);

/** True for a field that carries a sign-in secret: a password, passcode or one-time code. */
export function isSignInSecret(name: string): boolean {
  return classifyField(name) === 'password' && !wordsOf(name).some((w) => PAYMENT_SECRETS.has(w));
}

export function isSamlField(name: string): boolean {
  return name === 'SAMLResponse' || name === 'SAMLRequest';
}
