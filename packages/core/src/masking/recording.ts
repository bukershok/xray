import type { Exchange, Recording } from '../model';
import { looksLikeJwt } from '../decode';
import { maskHeaders } from './headers';
import { emptySummary, MASK, maskSecret, maskToken, scrubText, type MaskSummary } from './secrets';
import { maskBody, maskPath, maskUrl } from './values';

function contentType(headers: Record<string, string>): string | undefined {
  return Object.entries(headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1];
}

function maskCookieAttributes(attributes: Record<string, string>, s: MaskSummary) {
  const out = { ...attributes };
  for (const key of Object.keys(out)) {
    if (key.toLowerCase() === 'path') out[key] = maskPath(out[key] ?? '', s);
  }
  return out;
}

function maskExchange(ex: Exchange, s: MaskSummary): Exchange {
  return {
    ...ex,
    url: maskUrl(ex.url, s),
    initiatorUrl: ex.initiatorUrl === undefined ? undefined : maskUrl(ex.initiatorUrl, s),
    redirectTo: ex.redirectTo === undefined ? undefined : maskUrl(ex.redirectTo, s),
    requestHeaders: maskHeaders(ex.requestHeaders, s),
    postData: maskBody(ex.postData, contentType(ex.requestHeaders), s),
    cookiesSent: ex.cookiesSent.map((c) => {
      s.cookies++;
      return { ...c, value: maskSecret(c.value), path: maskPath(c.path, s) };
    }),
    cookiesSet: ex.cookiesSet.map((c) => {
      s.cookies++;
      return {
        ...c,
        value: maskSecret(c.value),
        attributes: maskCookieAttributes(c.attributes, s),
      };
    }),
    response: ex.response && { ...ex.response, headers: maskHeaders(ex.response.headers, s) },
    // The extension's id and where it ran: public, and needed for the mark in an export.
    ...(ex.extension ? { extension: { ...ex.extension } } : {}),
  };
}

/** Storage keys can hold a person or a client id, e.g. Provider.<client id>.<email>.idToken. */
function maskStorageKey(key: string, s: MaskSummary): string {
  return scrubText(key, s)
    .split('.')
    .map((part) => (/\d/.test(part) && part.length >= 16 ? maskSecret(part) : part))
    .join('.');
}

function maskFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${MASK}${name.slice(dot)}` : MASK;
}

/**
 * The single place that hides secrets. Every export, log line and AI request must go through it.
 * It keeps the facts needed to debug (names, attributes, JWT timing claims, SAML fields) and hides
 * values and everything that names a person.
 */
export function maskRecording(recording: Recording): {
  recording: Recording;
  summary: MaskSummary;
} {
  const summary = emptySummary();
  const masked: Recording = {
    ...recording,
    masked: true,
    name: scrubText(recording.name, summary),
    startUrl: maskUrl(recording.startUrl, summary),
    exchanges: recording.exchanges.map((ex) => maskExchange(ex, summary)),
    // An extension's own requests carry the same kinds of secret as the site's.
    ...(recording.extensionExchanges
      ? { extensionExchanges: recording.extensionExchanges.map((ex) => maskExchange(ex, summary)) }
      : {}),
    // Name, version and id come from the extension's public manifest: kept as they are.
    ...(recording.extensions ? { extensions: recording.extensions.map((e) => ({ ...e })) } : {}),
    storage: recording.storage.map((item) => ({
      ...item,
      key: maskStorageKey(item.key, summary),
      value: looksLikeJwt(item.value)
        ? maskToken(item.value, summary)
        : (summary.other++, maskSecret(item.value)),
    })),
    downloads: recording.downloads.map((d) => ({
      ...d,
      url: maskUrl(d.url, summary),
      filename: maskFileName(d.filename),
    })),
  };
  return { recording: masked, summary };
}
