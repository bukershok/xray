import type { ChainCertificate, ChainLink, ChainRole, SecurityNote } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A certificate this close to its end date is worth a look. */
export const CERT_WARN_DAYS = 14;
/** RSA keys shorter than this can be broken. */
const MIN_RSA_BITS = 2048;
/** Hash functions that are broken for signatures. */
const WEAK_SIGNATURE = /sha1|md5/i;

const CURVES: Record<string, string> = {
  prime256v1: 'P-256',
  secp384r1: 'P-384',
  secp521r1: 'P-521',
};

function keyText(c: ChainCertificate): string {
  if (c.keyType === 'rsa' || c.keyType === 'rsa-pss') {
    return c.keyBits ? `RSA ${c.keyBits}-bit` : 'RSA';
  }
  if (c.keyType === 'ec') return `EC ${CURVES[c.keyCurve ?? ''] ?? c.keyCurve ?? ''}`.trim();
  if (c.keyType === 'ed25519') return 'Ed25519';
  return c.keyType;
}

function roleOf(c: ChainCertificate, index: number, length: number): ChainRole {
  if (index === 0) return 'server';
  return index === length - 1 && c.selfSigned ? 'root' : 'intermediate';
}

function dateNotes(daysLeft: number): SecurityNote[] {
  if (daysLeft < 0) {
    return [{ tone: 'bad', text: 'It had expired. Browsers refuse an expired certificate.' }];
  }
  if (daysLeft < CERT_WARN_DAYS) return [{ tone: 'warn', text: `It ends in ${daysLeft} days.` }];
  return [];
}

function strengthNotes(c: ChainCertificate, role: ChainRole): SecurityNote[] {
  const notes: SecurityNote[] = [];
  if ((c.keyType === 'rsa' || c.keyType === 'rsa-pss') && c.keyBits && c.keyBits < MIN_RSA_BITS) {
    const text = `The key is short (${c.keyBits}-bit RSA) and can likely be broken. Use ${MIN_RSA_BITS} bits or more.`;
    notes.push({ tone: 'bad', text });
  }
  // A root's signature on itself is not checked by browsers, so only the others count.
  if (role !== 'root' && WEAK_SIGNATURE.test(c.signatureAlgorithm ?? '')) {
    const text = `It is signed with ${c.signatureAlgorithm}, a broken hash. Browsers likely refuse it.`;
    notes.push({ tone: 'bad', text });
  }
  return notes;
}

function trustNotes(c: ChainCertificate, role: ChainRole, last: boolean): SecurityNote[] {
  if (role === 'server' && c.selfSigned) {
    const text =
      "Self-signed: it vouches for itself. Browsers don't trust it unless someone adds it by hand. Fine for a test server only.";
    return [{ tone: 'warn', text }];
  }
  if (role === 'root') {
    const text =
      'Root: the authority signed its own certificate. Browsers trust it only if it is in their built-in list.';
    return [{ tone: 'neutral', text }];
  }
  if (last) {
    const text =
      'The server did not send the root. That is normal: browsers keep their own list of trusted roots.';
    return [{ tone: 'neutral', text }];
  }
  return [];
}

/** The chain the server sent, top-down from its own certificate, with plain notes. */
export function describeChain(chain: ChainCertificate[], at: number): ChainLink[] {
  return chain.map((c, i) => {
    const role = roleOf(c, i, chain.length);
    const daysLeft = Math.floor((c.validTo - at) / DAY_MS);
    return {
      ...c,
      role,
      daysLeft,
      keyText: keyText(c),
      notes: [
        ...trustNotes(c, role, i === chain.length - 1),
        ...dateNotes(daysLeft),
        ...strengthNotes(c, role),
      ],
    };
  });
}
