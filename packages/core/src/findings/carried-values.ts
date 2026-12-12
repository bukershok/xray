import { parseFormBody } from '../decode';
import type { Exchange } from '../model';

/** Where a request carries a value. */
export type Place = 'address' | 'referer' | 'body' | 'header';

export interface Carried {
  place: Place;
  /** The parameter, field or header name; empty for a path part or raw text. */
  name: string;
  value: string;
}

/** Headers left out: the browser fills them in, or another place already covers them. */
const SKIPPED_HEADERS = new Set([
  'cookie',
  'referer',
  ':path',
  ':authority',
  ':method',
  ':scheme',
  'host',
  'origin',
]);
/** How deep to follow an address inside an address, e.g. the page address an analytics call reports. */
const MAX_URL_DEPTH = 2;
const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:\/\//i;

function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** Every named value of an address: query, fragment, path parts, and addresses inside them. */
export function urlValues(url: string, depth = 0): Array<[string, string]> {
  const u = parseUrl(url);
  if (!u) return [];
  const fragment = new URLSearchParams(u.hash.slice(1).replace(/^[^?]*\?/, ''));
  const pairs: Array<[string, string]> = [
    ...u.searchParams,
    ...(u.hash.includes('=') ? [...fragment] : []),
    ...u.pathname
      .split('/')
      .filter(Boolean)
      .map((p): [string, string] => ['', decoded(p)]),
  ];
  if (depth >= MAX_URL_DEPTH) return pairs;
  const nested = pairs
    .filter(([, v]) => ABSOLUTE_URL.test(v))
    .flatMap(([, v]) => urlValues(v, depth + 1));
  return [...pairs, ...nested];
}

function jsonLeaves(value: unknown, key: string, out: Array<[string, string]>): void {
  if (typeof value === 'string') out.push([key, value]);
  else if (Array.isArray(value)) value.forEach((v) => jsonLeaves(v, key, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) jsonLeaves(v, k, out);
  }
}

/** Named string values of a JSON or form body. Other bodies count as one unnamed text. */
export function bodyFields(body: string | undefined): Array<[string, string]> {
  if (!body) return [];
  if (/^\s*[[{]/.test(body)) {
    try {
      const out: Array<[string, string]> = [];
      jsonLeaves(JSON.parse(body), '', out);
      return out;
    } catch {
      // Not JSON after all: read it as text below.
    }
  }
  const form = parseFormBody(body);
  return form && body.includes('=') ? [...form] : [['', body]];
}

/** The values a request sends, by place: its address, Referer header, body and other headers. */
export function carriedValues(ex: Exchange): Carried[] {
  const referer = ex.requestHeaders['referer'];
  const fields = bodyFields(ex.postData);
  const expanded = fields.flatMap(([name, value]): Array<[string, string]> =>
    ABSOLUTE_URL.test(value) ? [[name, value], ...urlValues(value)] : [[name, value]],
  );
  return [
    ...urlValues(ex.url).map(([name, value]) => ({ place: 'address' as const, name, value })),
    ...(referer ? urlValues(referer) : []).map(([name, value]) => ({
      place: 'referer' as const,
      name,
      value,
    })),
    ...expanded.map(([name, value]) => ({ place: 'body' as const, name, value })),
    ...Object.entries(ex.requestHeaders)
      .filter(([name]) => !SKIPPED_HEADERS.has(name.toLowerCase()))
      .map(([name, value]) => ({ place: 'header' as const, name: name.toLowerCase(), value })),
  ];
}
