// Cookie consent tools ("consent management platforms"): the cookies they write once a visitor
// has made a choice, and the hosts their banner scripts load from.

/** Cookie names that consent tools write after the visitor chose. Matched on the whole name. */
const CONSENT_COOKIES: readonly RegExp[] = [
  /^OptanonAlertBoxClosed$/i, // OneTrust
  /^OptanonConsent$/i, // OneTrust
  /^CookieConsent$/i, // Cookiebot
  /^cookieyes-consent$/i, // CookieYes
  /^didomi_token$/i, // Didomi
  /^euconsent-v2$/i, // IAB TCF consent string, written by many tools
  /^_iub_cs-/i, // iubenda
  /^cmplz_/i, // Complianz
  /^borlabs-cookie$/i, // Borlabs
  /^uc_user_interaction$/i, // Usercentrics
  /usercentrics/i,
];

/** Hosts that serve consent banners. Matched as the host itself or any host under it. */
const CONSENT_BANNER_HOSTS: readonly string[] = [
  'cookielaw.org',
  'onetrust.com',
  'cookiebot.com',
  'cookieyes.com',
  'didomi.io',
  'privacy-center.org',
  'usercentrics.eu',
  'usercentrics.com',
  'iubenda.com',
];

export function isConsentCookie(name: string): boolean {
  return CONSENT_COOKIES.some((pattern) => pattern.test(name));
}

/** True for a host that serves a cookie consent banner. */
export function isConsentBannerHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return CONSENT_BANNER_HOSTS.some((s) => host === s || host.endsWith(`.${s}`));
}
