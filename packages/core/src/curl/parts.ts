import { emptySummary, maskBody, maskHeaders, maskSecret, maskUrl } from '../masking';
import type { Exchange } from '../model';

/**
 * The mark masking puts in place of a hidden value: dots, then "#" and a short tag for long
 * values. Taken from masking itself, so the mark is defined in one place.
 */
const MASK = maskSecret('-');
/** The mark, not followed by "@": "••••@acme.test" is a masked email and reads well as it is. */
const MARK = new RegExp(`${MASK}(?:#[0-9a-f]+)?(?!@)`, 'g');
/** The mark as it appears inside an address or a form, percent-encoded. */
const ENCODED_MARK = new RegExp(`${encodeURIComponent(MASK)}(?:%23[0-9a-f]+)?`, 'gi');

const COOKIE_HIDDEN = '<cookie value hidden>';
const VALUE_HIDDEN = '<value hidden>';
/** No space, so the address stays one word. */
const URL_HIDDEN = '<hidden>';

/** Below space, and DEL: line breaks and controls. In a header they could start a new header. */
const FIRST_PRINTABLE = 0x20;
const DELETE = 0x7f;
const PSEUDO_HEADER_PREFIX = ':';
/** Masking changes the body's length, so the receiver must count it again. */
const DROPPED_HEADERS = new Set(['content-length']);

/** Masked unless the person asked for real values (a local copy, confirmed each time). */
export interface CopyOptions {
  real?: boolean;
}

export interface RequestParts {
  method: string;
  url: string;
  headers: Array<[string, string]>;
  body?: string;
}

export function oneLine(value: string): string {
  return Array.from(value, (ch) => {
    const code = ch.charCodeAt(0);
    return code < FIRST_PRINTABLE || code === DELETE ? ' ' : ch;
  }).join('');
}

function contentType(headers: Record<string, string>): string | undefined {
  return Object.entries(headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1];
}

function headerList(headers: Record<string, string>, real: boolean): Array<[string, string]> {
  const source = real ? headers : maskHeaders(headers, emptySummary());
  return Object.entries(source)
    .filter(([name]) => !name.startsWith(PSEUDO_HEADER_PREFIX))
    .filter(([name]) => !DROPPED_HEADERS.has(name.toLowerCase()))
    .map(([name, value]) => {
      const hidden = name.toLowerCase() === 'cookie' ? COOKIE_HIDDEN : VALUE_HIDDEN;
      return [oneLine(name), oneLine(real ? value : value.replace(MARK, hidden))];
    });
}

/** The parts of one request, with secrets replaced by readable placeholders unless real. */
export function requestParts(exchange: Exchange, { real = false }: CopyOptions = {}): RequestParts {
  const headers = headerList(exchange.requestHeaders, real);
  if (real) return { method: exchange.method, url: exchange.url, headers, body: exchange.postData };
  const summary = emptySummary();
  const url = maskUrl(exchange.url, summary).replace(ENCODED_MARK, URL_HIDDEN);
  const body = maskBody(exchange.postData, contentType(exchange.requestHeaders), summary)
    ?.replace(ENCODED_MARK, VALUE_HIDDEN)
    .replace(MARK, VALUE_HIDDEN);
  return { method: exchange.method, url, headers, body };
}
