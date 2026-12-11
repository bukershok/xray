// Approximates the browser's "site" (scheme plus registrable domain) without a full
// public suffix list. Covers IP addresses, localhost, country suffixes such as co.uk or com.sg,
// and hosting platforms where each customer gets their own site.
/** Second-level names that countries use as public suffixes, e.g. co.uk, com.sg, ac.il. */
const COUNTRY_SECOND_LEVEL = new Set([
  'ac',
  'co',
  'com',
  'edu',
  'gob',
  'go',
  'gov',
  'ltd',
  'mil',
  'ne',
  'net',
  'or',
  'org',
  'plc',
  'sch',
]);
const PLATFORM_SUFFIXES = new Set([
  'vercel.app',
  'pages.dev',
  'workers.dev',
  'github.io',
  'herokuapp.com',
  'netlify.app',
  'web.app',
  'firebaseapp.com',
  'azurewebsites.net',
  'cloudfront.net',
  'appspot.com',
]);

function safeUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  return safeUrl(url)?.host ?? url;
}

/** The host name without a port, as cookies see it. */
export function hostnameOf(url: string): string {
  return safeUrl(url)?.hostname ?? url;
}

export function originOf(url: string): string {
  return safeUrl(url)?.origin ?? url;
}

/** The query of an address; empty when the address cannot be read. */
export function searchParamsOf(url: string): URLSearchParams {
  return safeUrl(url)?.searchParams ?? new URLSearchParams();
}

export function pathOf(url: string): string {
  return safeUrl(url)?.pathname ?? url;
}

export function registrableDomain(hostname: string): string {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname) || hostname.includes(':') || !hostname.includes('.')) {
    return hostname;
  }
  const labels = hostname.split('.');
  const [second = '', tld = ''] = labels.slice(-2);
  const countrySuffix = tld.length === 2 && COUNTRY_SECOND_LEVEL.has(second);
  const take = countrySuffix || PLATFORM_SUFFIXES.has(`${second}.${tld}`) ? 3 : 2;
  return labels.slice(-take).join('.');
}

/** Scheme plus registrable domain, e.g. https://example.com. Ports do not matter. */
export function siteOf(url: string): string {
  const u = safeUrl(url);
  if (!u) return url;
  return `${u.protocol}//${registrableDomain(u.hostname)}`;
}

export function isSameSite(a: string, b: string): boolean {
  return siteOf(a) === siteOf(b);
}
