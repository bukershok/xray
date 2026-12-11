import { looksLikeJwt, parseFormBody } from '../decode';
import { classifyField, isSamlField } from './names';
import { maskSamlMessage } from './saml';
import { MASK, maskEmail, maskSecret, maskToken, scrubText, type MaskSummary } from './secrets';

/** Long values of mixed letters and digits with no spaces: ids, keys, hashes and tokens. */
const OPAQUE_MIN = 20;
/** Runs of this many digits or more are phone, card or account numbers. */
const LONG_NUMBER = /^\+?\d[\d\s-]{7,}\d$/;
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const KEPT_BODY_VALUES = new Set(['', 'true', 'false', 'null']);

function looksOpaque(value: string): boolean {
  return (
    value.length >= OPAQUE_MIN && !/\s/.test(value) && /\d/.test(value) && /[a-z]/i.test(value)
  );
}

/** A value whose name says nothing, in an address: hide it if it looks like a secret or a person. */
function maskLooseValue(value: string, summary: MaskSummary): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/\s/.test(value)) return maskUrl(value, summary);
  if (looksLikeJwt(value)) return maskToken(value, summary);
  if (looksOpaque(value) || LONG_NUMBER.test(value)) {
    summary.other++;
    return maskSecret(value);
  }
  return scrubText(value, summary);
}

/** Masks one named value. In a body, unknown values are hidden too: we cannot tell what they are. */
function maskField(name: string, value: string, summary: MaskSummary, inBody: boolean): string {
  if (isSamlField(name)) return maskSamlMessage(value, summary);
  switch (classifyField(name)) {
    case 'password':
      if (!value) return value;
      summary.passwords++;
      return MASK;
    case 'token':
      return value ? maskToken(value, summary) : value;
    case 'person':
      if (!value) return value;
      summary.other++;
      return EMAIL.test(value) ? maskEmail(value) : MASK;
    case 'safe':
      return maskLooseValue(value, summary);
    case 'unknown':
      if (!inBody) return maskLooseValue(value, summary);
      if (KEPT_BODY_VALUES.has(value)) return value;
      summary.other++;
      return MASK;
  }
}

function maskPathPart(part: string, summary: MaskSummary): string {
  let decoded = part;
  try {
    decoded = decodeURIComponent(part);
  } catch {
    // Not valid percent-encoding: judge the raw text.
  }
  if (EMAIL.test(decoded)) {
    summary.other++;
    return maskEmail(decoded);
  }
  if (looksLikeJwt(decoded)) return maskToken(decoded, summary);
  if (looksOpaque(decoded) || LONG_NUMBER.test(decoded)) {
    summary.other++;
    return maskSecret(decoded);
  }
  const scrubbed = scrubText(decoded, summary);
  return scrubbed === decoded ? part : encodeURIComponent(scrubbed);
}

/** Masks path parts that look like a token, an email or a number, e.g. /reset/<token>. */
export function maskPath(pathname: string, summary: MaskSummary): string {
  return pathname
    .split('/')
    .map((part) => maskPathPart(part, summary))
    .join('/');
}

const RELATIVE_BASE = 'http://relative.invalid';

function maskParams(params: URLSearchParams, summary: MaskSummary): URLSearchParams | null {
  const out = new URLSearchParams();
  let changed = false;
  for (const [k, v] of params) {
    const key = scrubText(k, summary);
    const m = maskField(key, v, summary, false);
    if (m !== v || key !== k) changed = true;
    out.append(key, m);
  }
  return changed ? out : null;
}

const WEB_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:', 'about:']);

/** A fragment may be a query (#a=1), a client-side route with a query (#/reset?t=1), or a word. */
function maskFragment(fragment: string, summary: MaskSummary): string {
  const q = fragment.indexOf('?');
  if (q >= 0) {
    const query = new URLSearchParams(fragment.slice(q + 1));
    const masked = maskParams(query, summary) ?? query;
    return `${maskPath(fragment.slice(0, q), summary)}?${masked.toString()}`;
  }
  if (fragment.includes('=')) {
    const params = new URLSearchParams(fragment);
    return (maskParams(params, summary) ?? params).toString();
  }
  return fragment.startsWith('/') ? maskPath(fragment, summary) : maskLooseValue(fragment, summary);
}

export function maskUrl(url: string, summary: MaskSummary): string {
  let u: URL;
  let relative = false;
  try {
    u = new URL(url);
  } catch {
    try {
      // Relative addresses, e.g. a Location header of /callback?token=... or an HTTP/2 :path.
      u = new URL(url, RELATIVE_BASE);
      relative = true;
    } catch {
      summary.other++;
      return '[address removed]';
    }
  }
  if (!WEB_SCHEMES.has(u.protocol)) {
    // data:, blob:, javascript: and the like carry content, not an address.
    if (u.protocol === 'about:') return url;
    summary.other++;
    return `${u.protocol}[content removed]`;
  }
  if (u.username || u.password) {
    u.username = '';
    u.password = '';
    summary.passwords++;
  }
  const path = maskPath(u.pathname, summary);
  if (path !== u.pathname) u.pathname = path;
  const search = maskParams(u.searchParams, summary);
  if (search) u.search = search.toString();
  if (u.hash.length > 1) u.hash = maskFragment(u.hash.slice(1), summary);
  return relative ? u.toString().slice(RELATIVE_BASE.length) : u.toString();
}

function maskJson(value: unknown, summary: MaskSummary, key = ''): unknown {
  if (typeof value === 'string') return maskField(key, value, summary, true);
  if (typeof value === 'number') {
    if (classifyField(key) === 'safe') return value;
    summary.other++;
    return MASK;
  }
  if (Array.isArray(value)) return value.map((v) => maskJson(v, summary, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [scrubText(k, summary), maskJson(v, summary, k)]),
    );
  }
  return value;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
}

/** A urlencoded form has no raw spaces or line breaks: anything else only looks like one. */
const FORM_SHAPE = /^[^=&\s]+=[^&\s]*(?:&[^=&\s]+=[^&\s]*)*$/;

/**
 * Masks a request body. The content type decides how it is read; JSON and urlencoded forms are
 * masked field by field, everything else (multipart, text, binary) is removed.
 */
export function maskBody(
  body: string | undefined,
  contentType: string | undefined,
  summary: MaskSummary,
): string | undefined {
  if (body === undefined || body === '') return body;
  const type = (contentType ?? '').toLowerCase();
  const trimmed = body.trimStart();
  const jsonLike = type.includes('json') || (!type && /^[[{]/.test(trimmed));
  const json = jsonLike ? parseJson(body) : undefined;
  if (json !== undefined) return JSON.stringify(maskJson(json, summary));
  const formLike = type.includes('x-www-form-urlencoded') || (!type && FORM_SHAPE.test(body));
  const form = formLike ? parseFormBody(body) : null;
  if (form) {
    const out = new URLSearchParams();
    for (const [k, v] of form) out.append(scrubText(k, summary), maskField(k, v, summary, true));
    return out.toString();
  }
  summary.other++;
  return `[body removed, ${body.length} characters]`;
}
