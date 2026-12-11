import type { ReasonText } from './cookie-reasons';

const CORS: Record<string, Omit<ReasonText, 'fix'> & { fix: (origin: string) => string }> = {
  MissingAllowOriginHeader: {
    short: 'no Access-Control-Allow-Origin header',
    why: 'The response did not say that this page may read it, so the browser hid the response from the page.',
    fix: (o) => `Make the server return Access-Control-Allow-Origin: ${o}.`,
  },
  AllowOriginMismatch: {
    short: 'Access-Control-Allow-Origin names another site',
    why: 'The response allows a different origin than this page.',
    fix: (o) => `Return Access-Control-Allow-Origin: ${o} for requests from this page.`,
  },
  WildcardOriginNotAllowed: {
    short: 'wildcard origin with credentials',
    why: 'The request sends cookies, and the server answered with Access-Control-Allow-Origin: *. Browsers do not allow that combination.',
    fix: (o) =>
      `Return the exact origin (${o}) in place of *, plus Access-Control-Allow-Credentials: true.`,
  },
  InvalidAllowCredentials: {
    short: 'credentials not allowed',
    why: 'The request sends cookies, but the response is missing Access-Control-Allow-Credentials: true.',
    fix: () => 'Add Access-Control-Allow-Credentials: true to the response.',
  },
  PreflightMissingAllowOriginHeader: {
    short: 'check request answered without Access-Control-Allow-Origin',
    why: 'Before the real request, the browser sent a check request (OPTIONS). Its answer did not allow this page.',
    fix: (o) =>
      `Answer OPTIONS requests with Access-Control-Allow-Origin: ${o} and the allowed methods and headers.`,
  },
  PreflightInvalidStatus: {
    short: 'check request failed',
    why: 'The browser sent a check request (OPTIONS) first, and the server answered with an error status.',
    fix: () => 'Make the server answer OPTIONS requests with status 204 or 200.',
  },
  HeaderDisallowedByPreflightResponse: {
    short: 'request header not allowed',
    why: 'The page sent a header that the server did not list in Access-Control-Allow-Headers.',
    fix: () => 'Add the header to Access-Control-Allow-Headers.',
  },
  MethodDisallowedByPreflightResponse: {
    short: 'method not allowed',
    why: 'The page used a method that the server did not list in Access-Control-Allow-Methods.',
    fix: () => 'Add the method to Access-Control-Allow-Methods.',
  },
};

export function corsReason(code: string, origin: string): ReasonText {
  const entry = CORS[code];
  if (!entry) {
    return {
      short: code,
      why: 'The browser blocked the response under its cross-origin rules (CORS).',
      fix: `Check the CORS headers the server returns for ${origin}.`,
    };
  }
  return { short: entry.short, why: entry.why, fix: entry.fix(origin) };
}
