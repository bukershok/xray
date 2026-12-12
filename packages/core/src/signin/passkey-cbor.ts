// A small reader for CBOR, the binary format of WebAuthn attestation objects and public keys.
// It reads only plain items and fails on anything odd (such as indefinite lengths), so the caller
// can say "could not be decoded" instead of guessing.

export type CborValue = number | string | boolean | null | Uint8Array | CborValue[] | CborMap;
export type CborMap = Map<number | string, CborValue>;

/** Attestation objects nest a few levels at most; deeper data is not WebAuthn. */
const MAX_DEPTH = 8;
const MAJOR_SHIFT = 5;
const INFO_MASK = 0x1f;
const BYTE = 256;

/** CBOR major types: the top 3 bits of an item's first byte. */
const MAJOR = { uint: 0, negint: 1, bytes: 2, text: 3, array: 4, map: 5, tag: 6, simple: 7 };

/** Additional info 24 to 27: the length follows in 1, 2, 4 or 8 bytes. */
const LENGTH_SIZES: Record<number, number> = { 24: 1, 25: 2, 26: 4, 27: 8 };
const SIMPLE_VALUES: Record<number, CborValue> = { 20: false, 21: true, 22: null, 23: null };
/** Half, single and double floats: skipped, WebAuthn does not use them. */
const FLOAT_SIZES: Record<number, number> = { 25: 2, 26: 4, 27: 8 };
const SMALLEST_FOLLOWING_LENGTH = 24;

interface Cursor {
  bytes: Uint8Array;
  at: number;
}

function take(c: Cursor, count: number): Uint8Array {
  if (c.at + count > c.bytes.length) throw new RangeError('CBOR data ends early');
  const out = c.bytes.subarray(c.at, c.at + count);
  c.at += count;
  return out;
}

function readLength(c: Cursor, info: number): number {
  if (info < SMALLEST_FOLLOWING_LENGTH) return info;
  const size = LENGTH_SIZES[info];
  if (!size) throw new RangeError('CBOR length not supported');
  return take(c, size).reduce((n, b) => n * BYTE + b, 0);
}

function readSimple(c: Cursor, info: number): CborValue {
  if (info in SIMPLE_VALUES) return SIMPLE_VALUES[info] ?? null;
  const size = FLOAT_SIZES[info];
  if (!size) throw new RangeError('CBOR simple value not supported');
  take(c, size);
  return null;
}

function readArray(c: Cursor, count: number, depth: number): CborValue[] {
  const out: CborValue[] = [];
  for (let i = 0; i < count; i++) out.push(readItem(c, depth + 1));
  return out;
}

function readMap(c: Cursor, count: number, depth: number): CborMap {
  const out: CborMap = new Map();
  for (let i = 0; i < count; i++) {
    const key = readItem(c, depth + 1);
    const value = readItem(c, depth + 1);
    if (typeof key === 'number' || typeof key === 'string') out.set(key, value);
  }
  return out;
}

function readItem(c: Cursor, depth: number): CborValue {
  if (depth > MAX_DEPTH) throw new RangeError('CBOR nested too deep');
  const first = take(c, 1)[0] ?? 0;
  const major = first >> MAJOR_SHIFT;
  const info = first & INFO_MASK;
  if (major === MAJOR.simple) return readSimple(c, info);
  const n = readLength(c, info);
  switch (major) {
    case MAJOR.uint:
      return n;
    case MAJOR.negint:
      return -1 - n;
    case MAJOR.bytes:
      return take(c, n).slice();
    case MAJOR.text:
      return new TextDecoder().decode(take(c, n));
    case MAJOR.array:
      return readArray(c, n, depth);
    case MAJOR.map:
      return readMap(c, n, depth);
    default:
      // A tag: the tagged item follows.
      return readItem(c, depth + 1);
  }
}

/** The first CBOR item from `offset`. Null when the bytes are not plain CBOR. */
export function readCbor(bytes: Uint8Array, offset = 0): CborValue | null {
  try {
    return readItem({ bytes, at: offset }, 0);
  } catch {
    // Malformed or unsupported data: the caller reports it as not readable.
    return null;
  }
}
