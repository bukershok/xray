import { cookieRejected } from './rules/cookie-rejected';
import { cookieWithheld } from './rules/cookie-withheld';
import { corsBlocked } from './rules/cors-blocked';
import { errorStatus } from './rules/error-status';
import { expiredTokenSent } from './rules/expired-token-sent';
import { longLivedSession } from './rules/long-lived-session';
import { redirectLoop } from './rules/redirect-loop';
import { samlResponse } from './rules/saml-response';
import { sessionCookieReadable } from './rules/session-cookie-readable';
import { tokenInStorage } from './rules/token-in-storage';
import { tokenInUrl } from './rules/token-in-url';
import type { Rule } from './types';

/** Every check. Add a rule by writing its file and listing it here. */
export const RULES: readonly Rule[] = [
  cookieWithheld,
  cookieRejected,
  redirectLoop,
  corsBlocked,
  expiredTokenSent,
  samlResponse,
  errorStatus,
  tokenInUrl,
  longLivedSession,
  sessionCookieReadable,
  tokenInStorage,
];
