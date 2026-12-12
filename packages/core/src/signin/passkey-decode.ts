// Reads the parts of a WebAuthn answer that are safe to explain. The challenge, credential id,
// signature and user handle are never kept: only names, flags and public settings leave here.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { readCbor, type CborMap, type CborValue } from './passkey-cbor';

/** Bits of the authenticator data flags byte (WebAuthn Level 3, section 6.1). */
export const FLAG = {
  /** User present: someone touched or clicked. */
  UP: 0x01,
  /** User verified: PIN, fingerprint or face. */
  UV: 0x04,
  /** Backup eligible: the passkey can be synced. */
  BE: 0x08,
  /** Backup state: the passkey is synced now. */
  BS: 0x10,
  /** Attested credential data: a new public key is included. */
  AT: 0x40,
  /** Extension data is included. */
  ED: 0x80,
} as const;

export type FlagName = keyof typeof FLAG;

/** Layout of authenticator data: rpIdHash, flags, sign count, then the new key if AT is set. */
const RP_ID_HASH_LENGTH = 32;
const FLAGS_AT = RP_ID_HASH_LENGTH;
const COUNT_AT = FLAGS_AT + 1;
const COUNT_LENGTH = 4;
const AAGUID_LENGTH = 16;
const CREDENTIAL_ID_LENGTH_SIZE = 2;
const MIN_AUTH_DATA_LENGTH = COUNT_AT + COUNT_LENGTH;
/** In a COSE public key, key 3 holds the algorithm number. */
const COSE_ALG_KEY = 3;
const BYTE = 256;

export interface ClientData {
  /** webauthn.create or webauthn.get */
  type: string;
  origin: string;
  crossOrigin?: boolean;
  topOrigin?: string;
}

export interface AuthData {
  /** SHA-256 of the relying party id, as hex. A hash of a public name, not a secret. */
  rpIdHash: string;
  flags: number;
  signCount: number;
  /** COSE algorithm of the new public key, when the data carries one. */
  algorithm?: number;
}

export interface Attestation {
  /** e.g. none, packed, apple, tpm, android-key, fido-u2f */
  format?: string;
  authData: AuthData | null;
}

const BASE64 = /^[A-Za-z0-9_\-+/]+={0,2}$/;

/** Bytes of a base64url (or base64) text. Null when the text is not base64. */
export function fromBase64url(value: string): Uint8Array | null {
  if (!BASE64.test(value)) return null;
  return new Uint8Array(Buffer.from(value, 'base64url'));
}

// The challenge is read by the schema only to be dropped: it is never kept.
const clientDataSchema = z.object({
  type: z.string(),
  origin: z.string(),
  crossOrigin: z.boolean().optional(),
  topOrigin: z.string().optional(),
});

/** The browser's own note on the ceremony: type and origin. The challenge is left out. */
export function decodeClientData(value: string): ClientData | null {
  const bytes = fromBase64url(value);
  if (!bytes) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    // Not JSON: the caller reports the client data as not readable.
    return null;
  }
  const result = clientDataSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

function readUint(bytes: Uint8Array, at: number, length: number): number {
  return bytes.subarray(at, at + length).reduce((n, b) => n * BYTE + b, 0);
}

/** The algorithm of the public key that follows the AAGUID and credential id. */
function keyAlgorithm(bytes: Uint8Array): number | undefined {
  const idLengthAt = MIN_AUTH_DATA_LENGTH + AAGUID_LENGTH;
  const idLength = readUint(bytes, idLengthAt, CREDENTIAL_ID_LENGTH_SIZE);
  const key = readCbor(bytes, idLengthAt + CREDENTIAL_ID_LENGTH_SIZE + idLength);
  const alg = key instanceof Map ? key.get(COSE_ALG_KEY) : undefined;
  return typeof alg === 'number' ? alg : undefined;
}

export function decodeAuthDataBytes(bytes: Uint8Array): AuthData | null {
  if (bytes.length < MIN_AUTH_DATA_LENGTH) return null;
  const flags = bytes[FLAGS_AT] ?? 0;
  return {
    rpIdHash: Buffer.from(bytes.subarray(0, RP_ID_HASH_LENGTH)).toString('hex'),
    flags,
    signCount: readUint(bytes, COUNT_AT, COUNT_LENGTH),
    algorithm: flags & FLAG.AT ? keyAlgorithm(bytes) : undefined,
  };
}

export function decodeAuthData(value: string): AuthData | null {
  const bytes = fromBase64url(value);
  return bytes ? decodeAuthDataBytes(bytes) : null;
}

/** The attestation object of a new passkey: its format and authenticator data. */
export function decodeAttestation(value: string): Attestation | null {
  const bytes = fromBase64url(value);
  const map: CborMap | null = bytes ? asMap(readCbor(bytes)) : null;
  if (!map) return null;
  const fmt = map.get('fmt');
  const authData = map.get('authData');
  return {
    format: typeof fmt === 'string' ? fmt : undefined,
    authData: authData instanceof Uint8Array ? decodeAuthDataBytes(authData) : null,
  };
}

function asMap(value: CborValue | null): CborMap | null {
  return value instanceof Map ? value : null;
}

export function hasFlag(data: AuthData, name: FlagName): boolean {
  return (data.flags & FLAG[name]) !== 0;
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}
