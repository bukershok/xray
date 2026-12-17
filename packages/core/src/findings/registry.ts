import { clickjacking } from './rules/clickjacking';
import { csrfMissing } from './rules/csrf-missing';
import { openRedirect } from './rules/open-redirect';
import { personalDataToAnalytics } from './rules/personal-data-to-analytics';
import { tokenLeak } from './rules/token-leak';
import { trackersBeforeConsent } from './rules/trackers-before-consent';
import { weakJwt } from './rules/weak-jwt';
import { cookieRejected } from './rules/cookie-rejected';
import { cookieWithheld } from './rules/cookie-withheld';
import { corsBlocked } from './rules/cors-blocked';
import { errorStatus } from './rules/error-status';
import { extensionSendsData } from './rules/extension-sends-data';
import { expiredTokenSent } from './rules/expired-token-sent';
import { loginCookieNotSecure } from './rules/login-cookie-not-secure';
import { longLivedSession } from './rules/long-lived-session';
import { missingHsts } from './rules/missing-hsts';
import { passwordOverHttp } from './rules/password-over-http';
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
  passwordOverHttp,
  loginCookieNotSecure,
  missingHsts,
  tokenLeak,
  personalDataToAnalytics,
  weakJwt,
  openRedirect,
  csrfMissing,
  trackersBeforeConsent,
  clickjacking,
  extensionSendsData,
];
