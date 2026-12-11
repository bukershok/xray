import { looksLikeJwt } from '../decode';
import { emptySummary, maskPath } from '../masking';
import { pathOf } from '../sites';

const ID_PLACEHOLDER = '{id}';

/** Hex strings this long (with at least one digit) are ids or hashes, e.g. a1b2c3d4. */
const HEX_ID_MIN_LENGTH = 8;
/** Mixed letter and digit strings this long are ids or keys, e.g. base64 ids. Short ones such as v2 or oauth2 are words. */
const OPAQUE_ID_MIN_LENGTH = 16;

const NUMBER = /^\d+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const HEX = /^[0-9a-f]+$/i;
const ID_CHARACTERS = /^[A-Za-z0-9_+=-]+$/;

function hasLetterAndDigit(value: string): boolean {
  return /\d/.test(value) && /[a-z]/i.test(value);
}

function looksLikeHexId(value: string): boolean {
  return value.length >= HEX_ID_MIN_LENGTH && HEX.test(value) && /\d/.test(value);
}

function looksLikeOpaqueId(value: string): boolean {
  return (
    value.length >= OPAQUE_ID_MIN_LENGTH && ID_CHARACTERS.test(value) && hasLetterAndDigit(value)
  );
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    // Not valid percent-encoding: judge the raw text.
    return segment;
  }
}

/**
 * True when a path segment names one thing (a number, id, email or token) rather than a kind of
 * thing. Anything the masking module would hide counts too, so no secret reaches a template.
 */
function isIdSegment(segment: string): boolean {
  const value = decodeSegment(segment);
  return (
    NUMBER.test(value) ||
    UUID.test(value) ||
    EMAIL.test(value) ||
    looksLikeJwt(value) ||
    looksLikeHexId(value) ||
    looksLikeOpaqueId(value) ||
    maskPath(segment, emptySummary()) !== segment
  );
}

/** The address path with ids replaced by {id}, so calls to the same endpoint group together. No query. */
export function pathTemplate(url: string): string {
  return pathOf(url)
    .split('/')
    .map((segment) => (segment && isIdSegment(segment) ? ID_PLACEHOLDER : segment))
    .join('/');
}
