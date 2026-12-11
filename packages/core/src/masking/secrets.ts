import { createHash } from 'node:crypto';
import { decodeJwt, looksLikeJwt } from '../decode';
import { classifyField } from './names';

/** Counts what was hidden, so people can see what a masked copy leaves out. */
export interface MaskSummary {
  cookies: number;
  tokens: number;
  passwords: number;
  other: number;
}

export function emptySummary(): MaskSummary {
  return { cookies: 0, tokens: 0, passwords: 0, other: 0 };
}

export const MASK = '••••';
export const JWT_SIGNATURE_MARK = 'MASKED';
/** Values shorter than this get no tag: a tag of a short value could be guessed. */
const TAG_MIN_LENGTH = 12;
const TAG_LENGTH = 4;

/**
 * Hides a value. Long values get a short tag made from a hash, so two masked values can still be
 * told apart (same tag, likely the same value) without showing any part of the value.
 */
export function maskSecret(value: string): string {
  if (value.length === 0) return value;
  if (value.length < TAG_MIN_LENGTH) return MASK;
  const tag = createHash('sha256').update(value).digest('hex').slice(0, TAG_LENGTH);
  return `${MASK}#${tag}`;
}

export function maskEmail(email: string): string {
  return `${MASK}@${email.split('@').pop() ?? ''}`;
}

const EMAIL_IN_TEXT = /[^\s@"'<>(),;:/\\[\]{}]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const JWT_IN_TEXT = /eyJ[\w-]*\.eyJ[\w-]*\.[\w-]*/g;

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function maskClaims(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    const kind = classifyField(k);
    if (kind === 'person' || kind === 'password' || kind === 'token') {
      out[k] = typeof v === 'string' && v.includes('@') ? maskEmail(v) : MASK;
    } else {
      out[k] = typeof v === 'string' ? scrubEmails(v) : v;
    }
  }
  return out;
}

/**
 * Keeps a JWT's header and its debugging claims (issuer, audience, times, scope), hides the
 * person's claims (email, name, subject) and removes the signature.
 */
export function maskJwt(token: string): string {
  const [header] = token.split('.');
  const decoded = decodeJwt(token);
  const payload = decoded ? base64UrlJson(maskClaims(decoded.payload)) : MASK;
  return `${header}.${payload}.${JWT_SIGNATURE_MARK}`;
}

/** Masks a token-like value, keeping JWT debugging claims. Counts it as a token. */
export function maskToken(value: string, summary: MaskSummary): string {
  summary.tokens++;
  return looksLikeJwt(value) ? maskJwt(value) : maskSecret(value);
}

function scrubEmails(text: string, summary?: MaskSummary): string {
  return text.replace(EMAIL_IN_TEXT, (email) => {
    if (summary) summary.other++;
    return maskEmail(email);
  });
}

/** Hides emails and JWTs found anywhere inside free text. */
export function scrubText(text: string, summary: MaskSummary): string {
  const noJwt = text.replace(JWT_IN_TEXT, (jwt) => maskToken(jwt, summary));
  return scrubEmails(noJwt, summary);
}
