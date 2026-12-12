// What the browser's cookie block reasons mean, in plain words.
// Reason names come from the Chrome DevTools Protocol.

export interface ReasonText {
  /** A few words for a list. */
  short: string;
  /** One or two sentences: why it happened. */
  why: string;
  /** What to change. */
  fix: string;
}

const strictFix =
  'Set the cookie with SameSite=Lax. Lax cookies are still sent when a person arrives from another site by a link or redirect.';

const SEND_REASONS: Record<string, ReasonText> = {
  SameSiteStrict: {
    short: 'SameSite=Strict, visit came from another site',
    why: 'The cookie uses SameSite=Strict. This request was part of a visit that started on another site, so the browser kept the cookie back.',
    fix: strictFix,
  },
  SchemefulSameSiteStrict: {
    short: 'SameSite=Strict, visit came from another site',
    why: 'The cookie uses SameSite=Strict. This request was part of a visit that started on another site, so the browser kept the cookie back.',
    fix: strictFix,
  },
  SameSiteLax: {
    short: 'SameSite=Lax, cross-site request',
    why: 'The cookie uses SameSite=Lax. Lax cookies are not sent on cross-site form posts or background calls.',
    fix: 'If other sites must send this cookie, use SameSite=None with Secure. Otherwise keep the flow on one site.',
  },
  SchemefulSameSiteLax: {
    short: 'SameSite=Lax, cross-site request',
    why: 'The cookie uses SameSite=Lax. Lax cookies are not sent on cross-site form posts or background calls.',
    fix: 'If other sites must send this cookie, use SameSite=None with Secure. Otherwise keep the flow on one site.',
  },
  SameSiteUnspecifiedTreatedAsLax: {
    short: 'no SameSite, treated as Lax',
    why: 'The cookie has no SameSite attribute, so the browser treats it as Lax and does not send it on this cross-site request.',
    fix: 'Set SameSite explicitly: None with Secure if other sites must send it, otherwise Lax.',
  },
  SchemefulSameSiteUnspecifiedTreatedAsLax: {
    short: 'no SameSite, treated as Lax',
    why: 'The cookie has no SameSite attribute, so the browser treats it as Lax and does not send it on this cross-site request.',
    fix: 'Set SameSite explicitly: None with Secure if other sites must send it, otherwise Lax.',
  },
  SecureOnly: {
    short: 'Secure cookie on an http request',
    why: 'The cookie is marked Secure, and this request did not use https.',
    fix: 'Serve this address over https.',
  },
  DomainMismatch: {
    short: 'domain does not match',
    why: 'The cookie belongs to a different host than the one this request went to.',
    fix: 'If this host needs the cookie, set its Domain attribute to the parent domain both hosts share.',
  },
  NotOnPath: {
    short: 'path does not match',
    why: 'The cookie Path attribute does not cover this address.',
    fix: 'If this address needs the cookie, set Path=/ or a path that covers it.',
  },
  ThirdPartyPhaseout: {
    short: 'third-party cookie blocked',
    why: 'The browser blocks cookies sent to other sites embedded in a page.',
    fix: 'Avoid relying on third-party cookies. Use a redirect-based login or a first-party domain.',
  },
  ThirdPartyBlockedInFirstPartySet: {
    short: 'third-party cookie blocked',
    why: 'The browser blocks cookies sent to other sites embedded in a page.',
    fix: 'Avoid relying on third-party cookies. Use a redirect-based login or a first-party domain.',
  },
  UserPreferences: {
    short: 'blocked by browser settings',
    why: 'The browser settings block this cookie.',
    fix: 'Check the browser cookie settings.',
  },
};

const STORE_REASONS: Record<string, ReasonText> = {
  SameSiteNoneInsecure: {
    short: 'SameSite=None without Secure',
    why: 'A cookie with SameSite=None must also be marked Secure. The browser refused to store it.',
    fix: 'Add the Secure attribute and serve the site over https.',
  },
  SecureOnly: {
    short: 'Secure cookie set over http',
    why: 'The cookie is marked Secure, but it was set by an http response, so the browser refused to store it.',
    fix: 'Serve this response over https.',
  },
  InvalidDomain: {
    short: 'invalid Domain attribute',
    why: 'The Domain attribute does not cover the site that set the cookie.',
    fix: 'Remove the Domain attribute or set it to this site.',
  },
  InvalidPrefix: {
    short: 'invalid __Host- or __Secure- prefix',
    why: 'The cookie name prefix requires attributes the cookie does not have.',
    fix: '__Host- cookies need Secure, Path=/ and no Domain. __Secure- cookies need Secure.',
  },
  DisallowedCharacter: {
    short: 'invalid character',
    why: 'The cookie contains a character the browser does not accept.',
    fix: 'Encode the cookie value, for example with base64url.',
  },
  ...SEND_REASONS,
};

const FALLBACK: ReasonText = {
  short: 'blocked by the browser',
  why: 'The browser blocked this cookie.',
  fix: 'Check the cookie attributes against the page that uses it.',
};

/**
 * Reasons that only say the cookie belongs to another host or path. The browser is doing its job:
 * the cookie was never meant for this request. They matter only when the request then fails.
 */
const SCOPE_REASONS = new Set(['DomainMismatch', 'NotOnPath', 'PortMismatch', 'SchemeMismatch']);

export function isScopeReason(reason: string): boolean {
  return SCOPE_REASONS.has(reason);
}

/**
 * Why the cookie was kept back, unless it simply was not meant for this request. A policy reason
 * (SameSite, Secure, third party) wins over a scope reason, since that is the one to fix.
 */
export function withheldReason(c: { blockedReasons: string[] }): string | undefined {
  return c.blockedReasons.find((r) => !isScopeReason(r));
}

export function sendReason(reason: string): ReasonText {
  return SEND_REASONS[reason] ?? { ...FALLBACK, short: reason };
}

export function storeReason(reason: string): ReasonText {
  return STORE_REASONS[reason] ?? { ...FALLBACK, short: reason };
}

const SESSION_WORDS = new Set(['auth', 'authn', 'token', 'jwt', 'login', 'logged', 'sso', 'saml']);
// Words such as sid, sess, session, sessionid, phpsessid, apisid, connect.sid.
const SESSION_WORD = /^(sess(ion)?(id)?|\w*sessid|\w*sid)$/;
// Anti-forgery cookies are meant to be read by scripts and are not a login.
const CSRF_NAME = /csrf|xsrf/i;

/** Session ids are long random strings; a plain value shorter than this is a flag, not a login. */
const MIN_SESSION_VALUE_LENGTH = 16;
const FLAG_VALUES = new Set(['yes', 'no', 'true', 'false', 'on', 'off', '0', '1']);
// Plain letters and digits only: masked copies hide values behind bullets ("••••#ab12"), and a
// hidden value must still count as a possible session, so it never matches this.
const PLAIN_VALUE = /^[A-Za-z0-9_-]*$/;

/** True for a value such as "no" or "1": a cookie that only remembers a choice or a state. */
function isFlagValue(value: string): boolean {
  if (FLAG_VALUES.has(value.toLowerCase())) return true;
  return value.length < MIN_SESSION_VALUE_LENGTH && PLAIN_VALUE.test(value);
}

/**
 * A rough guess at whether a cookie keeps someone signed in. Whole words count, so "sidebar" and
 * "author" do not. When the value is known, a short flag such as logged_in=no is not a session.
 */
export function looksLikeSessionCookie(name: string, value?: string): boolean {
  if (CSRF_NAME.test(name)) return false;
  if (value !== undefined && isFlagValue(value)) return false;
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.some((w) => SESSION_WORDS.has(w) || SESSION_WORD.test(w));
}
