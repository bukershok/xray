// Test support: builds WebAuthn answers the way a browser sends them. Secret values (challenge,
// credential id, signature, user handle) carry the word "planted" so the canary can find them.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { FLAG, type FlagName } from './passkey-decode';

type CborIn = number | string | Uint8Array | CborIn[] | Map<number | string, CborIn>;

const MAJOR = { uint: 0, negint: 1, bytes: 2, text: 3, array: 4, map: 5 };
const MAJOR_SHIFT = 5;
const ONE_BYTE_LENGTH = 24;
const TWO_BYTE_LENGTH = 25;
const BYTE = 256;
const AAGUID_LENGTH = 16;
const KEY_COORDINATE_LENGTH = 32;
/** COSE key fields: kty 2 (EC2), crv 1 (P-256). */
const COSE_EC2 = 2;
const COSE_P256 = 1;
const ES256 = -7;

function head(major: number, n: number): number[] {
  const type = major << MAJOR_SHIFT;
  if (n < ONE_BYTE_LENGTH) return [type | n];
  if (n < BYTE) return [type | ONE_BYTE_LENGTH, n];
  return [type | TWO_BYTE_LENGTH, Math.floor(n / BYTE), n % BYTE];
}

function cbor(value: CborIn): number[] {
  if (typeof value === 'number') {
    return value >= 0 ? head(MAJOR.uint, value) : head(MAJOR.negint, -1 - value);
  }
  if (typeof value === 'string') {
    const bytes = [...Buffer.from(value)];
    return [...head(MAJOR.text, bytes.length), ...bytes];
  }
  if (value instanceof Uint8Array) return [...head(MAJOR.bytes, value.length), ...value];
  if (Array.isArray(value)) return [...head(MAJOR.array, value.length), ...value.flatMap(cbor)];
  const entries = [...value].flatMap(([k, v]) => [...cbor(k), ...cbor(v)]);
  return [...head(MAJOR.map, value.size), ...entries];
}

export function b64url(value: string | Uint8Array | number[]): string {
  const bytes = typeof value === 'string' ? Buffer.from(value) : Buffer.from(value);
  return bytes.toString('base64url');
}

export function bytes(text: string): Uint8Array {
  return new Uint8Array(Buffer.from(text));
}

export interface FakeAuthData {
  rpId: string;
  flags: FlagName[];
  signCount?: number;
  /** Set for a new passkey: the key follows the flags. */
  credentialId?: string;
  alg?: number;
}

function coseKey(alg: number): number[] {
  const zero = new Uint8Array(KEY_COORDINATE_LENGTH);
  return cbor(
    new Map<number, CborIn>([
      [1, COSE_EC2],
      [3, alg],
      [-1, COSE_P256],
      [-2, zero],
      [-3, zero],
    ]),
  );
}

export function authData(a: FakeAuthData): Uint8Array {
  const flagBits = a.flags.reduce((f, n) => f | FLAG[n], a.credentialId ? FLAG.AT : 0);
  const count = Buffer.alloc(4);
  count.writeUInt32BE(a.signCount ?? 0);
  const out = [...createHash('sha256').update(a.rpId).digest(), flagBits, ...count];
  if (a.credentialId) {
    const id = [...Buffer.from(a.credentialId)];
    out.push(...new Array<number>(AAGUID_LENGTH).fill(0), Math.floor(id.length / BYTE));
    out.push(id.length % BYTE, ...id, ...coseKey(a.alg ?? ES256));
  }
  return Uint8Array.from(out);
}

export function clientDataJSON(type: string, origin: string, challenge: string): string {
  return b64url(JSON.stringify({ type, challenge: b64url(challenge), origin, crossOrigin: false }));
}

export interface FakeRegistration extends FakeAuthData {
  origin: string;
  challenge: string;
  credentialId: string;
  format: string;
  attStmt?: Map<number | string, CborIn>;
  attachment?: string;
  transports?: string[];
  discoverable?: boolean;
}

/** The JSON a page posts after navigator.credentials.create(). */
export function registrationBody(r: FakeRegistration): Record<string, unknown> {
  const attestation = new Map<string, CborIn>([
    ['fmt', r.format],
    ['attStmt', r.attStmt ?? new Map()],
    ['authData', authData(r)],
  ]);
  return {
    id: b64url(r.credentialId),
    rawId: b64url(r.credentialId),
    type: 'public-key',
    authenticatorAttachment: r.attachment,
    response: {
      clientDataJSON: clientDataJSON('webauthn.create', r.origin, r.challenge),
      attestationObject: b64url(cbor(attestation)),
      transports: r.transports ?? [],
    },
    clientExtensionResults:
      r.discoverable === undefined ? {} : { credProps: { rk: r.discoverable } },
  };
}

export interface FakeAssertion extends FakeAuthData {
  origin: string;
  challenge: string;
  credentialId: string;
  userHandle?: string;
}

/** The JSON a page posts after navigator.credentials.get(). */
export function assertionBody(a: FakeAssertion): Record<string, unknown> {
  return {
    id: b64url(a.credentialId),
    rawId: b64url(a.credentialId),
    type: 'public-key',
    response: {
      clientDataJSON: clientDataJSON('webauthn.get', a.origin, a.challenge),
      authenticatorData: b64url(authData({ ...a, credentialId: undefined })),
      signature: b64url(`planted-signature-${a.challenge}`),
      userHandle: a.userHandle ? b64url(a.userHandle) : undefined,
    },
  };
}

/** Field names whose values are secret in a passkey body, at any depth. */
export const PASSKEY_SECRET_NAMES = [
  'id',
  'rawId',
  'challenge',
  'clientDataJSON',
  'attestationObject',
  'authenticatorData',
  'signature',
  'userHandle',
  'public_key_credential',
  'username',
  'displayName',
];

/** Every secret value in a passkey body: nested JSON, JSON text in fields, and the challenge. */
export function passkeySecrets(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string' && value.trimStart().startsWith('{')) {
    return passkeySecrets(JSON.parse(value), out);
  }
  if (!value || typeof value !== 'object') return out;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && PASSKEY_SECRET_NAMES.includes(key)) out.push(child);
    if (key === 'clientDataJSON' && typeof child === 'string') {
      passkeySecrets(Buffer.from(child, 'base64url').toString(), out);
    }
    passkeySecrets(child, out);
  }
  return out;
}
