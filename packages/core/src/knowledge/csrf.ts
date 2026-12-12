// Signs that a request carries protection against cross-site request forgery (CSRF): a token
// another site cannot read, or a custom header another site cannot send without permission.

/** Request headers that carry a CSRF token, or that a plain cross-site form cannot set. */
const CSRF_HEADERS = new Set([
  'x-csrf-token',
  'x-xsrf-token',
  'x-csrftoken',
  'csrf-token',
  'x-requested-with',
]);

/** Body field names of CSRF tokens, e.g. csrf_token, authenticity_token, _token. */
const CSRF_FIELD = /csrf|xsrf|authenticity|_token|verificationtoken/i;

export function isCsrfHeader(name: string): boolean {
  return CSRF_HEADERS.has(name.toLowerCase());
}

export function isCsrfField(name: string): boolean {
  return CSRF_FIELD.test(name);
}
