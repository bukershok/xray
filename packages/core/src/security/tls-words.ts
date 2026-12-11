// Plain words for the names the browser uses in a TLS handshake.

const GROUPS: Record<string, string> = {
  X25519: 'Elliptic-curve Diffie-Hellman on Curve25519',
  X25519MLKEM768:
    'Hybrid: Diffie-Hellman on Curve25519 plus ML-KEM-768, a key exchange built to resist future quantum computers',
  X25519Kyber768Draft00:
    'Hybrid: Diffie-Hellman on Curve25519 plus an early post-quantum draft (Kyber)',
  'P-256': 'Elliptic-curve Diffie-Hellman on the NIST P-256 curve',
  'P-384': 'Elliptic-curve Diffie-Hellman on the NIST P-384 curve',
  'P-521': 'Elliptic-curve Diffie-Hellman on the NIST P-521 curve',
};

/** Groups that include a post-quantum key exchange. */
const POST_QUANTUM = /MLKEM|Kyber/i;

const CIPHERS: Record<string, string> = {
  AES_128_GCM: 'AES with a 128-bit key, in GCM mode (encrypts and checks the data)',
  AES_256_GCM: 'AES with a 256-bit key, in GCM mode (encrypts and checks the data)',
  CHACHA20_POLY1305: 'ChaCha20 with Poly1305 (encrypts and checks the data)',
};

// TLS signature schemes (RFC 8446, section 4.2.3) by their number.
const SIGNATURES: Record<number, string> = {
  0x0401: 'RSA PKCS#1 with SHA-256',
  0x0501: 'RSA PKCS#1 with SHA-384',
  0x0601: 'RSA PKCS#1 with SHA-512',
  0x0403: 'ECDSA on P-256 with SHA-256',
  0x0503: 'ECDSA on P-384 with SHA-384',
  0x0603: 'ECDSA on P-521 with SHA-512',
  0x0804: 'RSA-PSS with SHA-256',
  0x0805: 'RSA-PSS with SHA-384',
  0x0806: 'RSA-PSS with SHA-512',
  0x0807: 'Ed25519',
  0x0808: 'Ed448',
};

/** Protocol versions the browser still accepts but that are out of date. */
const OLD_PROTOCOLS = new Set(['SSL 3.0', 'TLS 1.0', 'TLS 1.1']);

export function keyExchangeWords(group: string | undefined, keyExchange: string): string {
  if (group) return GROUPS[group] ?? `Diffie-Hellman with the ${group} group`;
  return keyExchange ? `${keyExchange} key exchange` : 'Not reported';
}

export function isPostQuantum(group: string | undefined): boolean {
  return !!group && POST_QUANTUM.test(group);
}

export function cipherWords(cipher: string): string {
  return CIPHERS[cipher] ?? cipher.replaceAll('_', ' ');
}

export function signatureWords(scheme: number | undefined): string | undefined {
  if (scheme === undefined) return undefined;
  return SIGNATURES[scheme] ?? `Signature scheme ${scheme}`;
}

export function isOldProtocol(protocol: string): boolean {
  return OLD_PROTOCOLS.has(protocol);
}
