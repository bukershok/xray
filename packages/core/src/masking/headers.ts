import { looksLikeJwt } from '../decode';
import { maskSecret, maskToken, type MaskSummary } from './secrets';
import { maskUrl } from './values';

/** Headers that carry a credential. Their scheme word (e.g. Bearer) is kept, the value masked. */
const SECRET_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'x-api-key',
  'api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-xsrf-token',
  'x-amz-security-token',
]);

/**
 * Headers whose values help debugging and never hold a secret. Every header not listed here, and
 * not handled above or below, is masked: a new or custom header is hidden until we know it is safe.
 */
const SAFE_HEADERS = new Set([
  ':method',
  ':scheme',
  ':authority',
  ':status',
  'accept',
  'accept-ch',
  'accept-encoding',
  'accept-language',
  'accept-ranges',
  'age',
  'alt-svc',
  'cache-control',
  'connection',
  'content-encoding',
  'content-language',
  'content-length',
  'content-security-policy',
  'content-security-policy-report-only',
  'content-type',
  'cross-origin-embedder-policy',
  'cross-origin-opener-policy',
  'cross-origin-opener-policy-report-only',
  'cross-origin-resource-policy',
  'date',
  'dnt',
  'expires',
  'host',
  'keep-alive',
  'last-modified',
  'origin',
  'permissions-policy',
  'pragma',
  'priority',
  'referrer-policy',
  'server',
  'strict-transport-security',
  'te',
  'timing-allow-origin',
  'transfer-encoding',
  'upgrade-insecure-requests',
  'user-agent',
  'vary',
  'www-authenticate',
  'x-content-type-options',
  'x-frame-options',
  'x-requested-with',
  'x-xss-protection',
]);
const SAFE_HEADER_PREFIXES = ['sec-ch-', 'sec-fetch-', 'access-control-'];

/** Headers that hold an address: kept, with the secrets inside it masked. */
const URL_HEADERS = new Set(['location', 'referer', 'content-location', ':path']);

function maskCookieHeader(value: string, summary: MaskSummary): string {
  return value
    .split(';')
    .map((part) => {
      const eq = part.indexOf('=');
      if (eq < 0) return part;
      summary.cookies++;
      return `${part.slice(0, eq)}=${maskSecret(part.slice(eq + 1).trim())}`;
    })
    .join(';');
}

function maskSetCookieHeader(value: string, summary: MaskSummary): string {
  return value
    .split('\n')
    .map((line) => {
      const [pair, ...rest] = line.split(';');
      const eq = pair?.indexOf('=') ?? -1;
      if (!pair || eq < 0) return line;
      summary.cookies++;
      return [`${pair.slice(0, eq)}=${maskSecret(pair.slice(eq + 1).trim())}`, ...rest].join(';');
    })
    .join('\n');
}

function isSafeHeader(lower: string): boolean {
  return SAFE_HEADERS.has(lower) || SAFE_HEADER_PREFIXES.some((p) => lower.startsWith(p));
}

function maskHeader(lower: string, value: string, summary: MaskSummary): string {
  if (lower === 'cookie') return maskCookieHeader(value, summary);
  if (lower === 'set-cookie') return maskSetCookieHeader(value, summary);
  if (URL_HEADERS.has(lower)) return maskUrl(value, summary);
  if (SECRET_HEADERS.has(lower)) {
    const m = /^(\w+)\s+(.+)$/.exec(value);
    return m?.[1] && m[2] ? `${m[1]} ${maskToken(m[2], summary)}` : maskToken(value, summary);
  }
  if (isSafeHeader(lower)) return value;
  if (looksLikeJwt(value)) return maskToken(value, summary);
  summary.other++;
  return maskSecret(value);
}

export function maskHeaders(
  headers: Record<string, string>,
  summary: MaskSummary,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    out[name] = maskHeader(name.toLowerCase(), value, summary);
  }
  return out;
}
