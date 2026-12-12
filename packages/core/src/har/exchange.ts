import type { Connection, Exchange } from '../model';
import { cookiesSentBy, cookiesSetBy, rememberCookies, type CookieJar } from './cookies';
import { headerRecord } from './headers';
import { resourceTypeOf } from './resource-type';
import type { HarEntry } from './schema';

// A HAR file is written by any tool, so text that a browser recording would make itself (method,
// error code, types) is checked against a strict shape here; anything else is dropped.
const METHOD = /^[A-Z][A-Z-]{0,23}$/;
const ERROR_CODE = /^(?:net::ERR_|NS_ERROR_|NS_BINDING_)[A-Z0-9_]{1,60}$/;
const ABORTED_CODES = new Set(['net::ERR_ABORTED', 'NS_BINDING_ABORTED']);
const NO_ERROR_CODE = 'no answer recorded';
/** Reason phrases are words: "Not Found", "I'm a teapot". Masking keeps them, so nothing else. */
const STATUS_TEXT = /^[A-Za-z][A-Za-z '-]{0,40}$/;
const MIME_TYPE = /^[\w.+-]+\/[\w.+-]+$/;
const INITIATOR_TYPES = new Set(['parser', 'script', 'preload', 'preflight', 'other']);
const DEFAULT_INITIATOR = 'other';
const IP_ADDRESS = /^\[?[0-9a-f.:]{2,45}\]?$/i;
const SHORT_WORD = /^[\w./-]{1,16}$/;
const WEB_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:']);
/** An answer of 0 means no answer came back. */
const NO_ANSWER = 0;
const REDIRECT_CLASS = 3;
const STATUS_CLASS_SIZE = 100;

export function webUrlOf(url: string): string | undefined {
  try {
    const u = new URL(url);
    return WEB_SCHEMES.has(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}

function postDataOf(entry: HarEntry): string | undefined {
  const post = entry.request.postData;
  if (post?.text) return post.text;
  if (!post?.params?.length) return undefined;
  return new URLSearchParams(
    post.params.map((p): [string, string] => [p.name, p.value ?? '']),
  ).toString();
}

function failureOf(entry: HarEntry): Exchange['failure'] {
  const error = entry._error ?? entry.response._error;
  if (!error && entry.response.status !== NO_ANSWER) return undefined;
  const errorText = error && ERROR_CODE.test(error) ? error : NO_ERROR_CODE;
  return { errorText, canceled: ABORTED_CODES.has(errorText) };
}

function responseOf(entry: HarEntry): Exchange['response'] {
  const r = entry.response;
  if (r.status === NO_ANSWER) return undefined;
  const headers = headerRecord(r.headers);
  // Taken from the Content-Type header, as the browser does, not from the exporter's own field:
  // masking keeps this header, so the type shows nothing that the header does not.
  const mime = headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  return {
    status: r.status,
    statusText: r.statusText && STATUS_TEXT.test(r.statusText) ? r.statusText : '',
    headers,
    mimeType: mime && MIME_TYPE.test(mime) ? mime : undefined,
  };
}

function connectionOf(entry: HarEntry): Connection | undefined {
  const ip = entry.serverIPAddress ?? '';
  const version = entry.response.httpVersion?.toLowerCase() ?? '';
  const id = entry.connection ?? '';
  const c: Connection = {
    id: SHORT_WORD.test(id) ? id : undefined,
    remoteIp: IP_ADDRESS.test(ip) ? ip : undefined,
    httpVersion: SHORT_WORD.test(version) ? version : undefined,
  };
  return c.id || c.remoteIp || c.httpVersion ? c : undefined;
}

/** Where a 3xx answer sent the browser: HAR's redirectURL, else the Location header. */
function redirectTargetOf(entry: HarEntry, url: string, response: Exchange['response']) {
  if (!response || Math.floor(response.status / STATUS_CLASS_SIZE) !== REDIRECT_CLASS)
    return undefined;
  const target = entry.response.redirectURL || response.headers['location'];
  if (!target) return undefined;
  try {
    return webUrlOf(new URL(target, url).href);
  } catch {
    return undefined;
  }
}

function initiatorOf(entry: HarEntry): { type: string; url?: string } {
  const type = entry._initiator?.type ?? '';
  const url = entry._initiator?.url ? webUrlOf(entry._initiator.url) : undefined;
  return { type: INITIATOR_TYPES.has(type) ? type : DEFAULT_INITIATOR, url };
}

/**
 * One HAR entry as an exchange of its own (hop 0). Redirect chains are joined afterwards.
 * Returns undefined for entries that are not web requests, e.g. data: addresses.
 */
export function entryToExchange(
  entry: HarEntry,
  index: number,
  jar: CookieJar,
): Exchange | undefined {
  const url = webUrlOf(entry.request.url);
  const method = entry.request.method.toUpperCase();
  if (!url || !METHOD.test(method)) return undefined;
  const host = new URL(url).hostname;
  const requestHeaders = headerRecord(entry.request.headers);
  const response = responseOf(entry);
  const cookiesSet = cookiesSetBy(response?.headers ?? {}, entry.response.cookies, host);
  const cookiesSent = cookiesSentBy(entry.request.cookies, requestHeaders['cookie'], host, jar);
  rememberCookies(jar, cookiesSet, host);
  const initiator = initiatorOf(entry);
  const requestId = `har-${index}`;
  return {
    id: `${requestId}:0`,
    requestId,
    hop: 0,
    url,
    method,
    resourceType: resourceTypeOf(entry, requestHeaders),
    initiatorType: initiator.type,
    initiatorUrl: initiator.url,
    startedAt: Date.parse(entry.startedDateTime),
    requestHeaders,
    postData: postDataOf(entry),
    cookiesSent,
    response,
    cookiesSet,
    redirectTo: redirectTargetOf(entry, url, response),
    connection: connectionOf(entry),
    failure: failureOf(entry),
  };
}
