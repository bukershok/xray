import { X509Certificate } from 'node:crypto';
import type { RawEvent, Recording } from '../model';
import { certificateChainEvent } from './cdp-events';

type CertificateChain = NonNullable<Recording['certificates']>[number];
type ChainCertificate = CertificateChain['chain'][number];

/** The raw event the recorder adds when it asked the browser for an origin's certificates. */
export const CERTIFICATE_CHAIN_EVENT = 'Xray.certificateChain';
/** A recording keeps the chains of at most this many origins. */
export const MAX_CHAIN_ORIGINS = 50;
/** And at most this many certificates per chain. Real chains have two to four. */
export const MAX_CHAIN_CERTIFICATES = 8;

/** Reads "CN=name\nO=org" (one attribute per line, as Node writes it) into its parts. */
function nameParts(distinguishedName: string): { name?: string; org?: string } {
  const parts = new Map<string, string>();
  for (const line of distinguishedName.split('\n')) {
    const eq = line.indexOf('=');
    if (eq > 0 && !parts.has(line.slice(0, eq))) parts.set(line.slice(0, eq), line.slice(eq + 1));
  }
  return { name: parts.get('CN'), org: parts.get('O') };
}

function signedByItself(cert: X509Certificate): boolean {
  if (cert.subject !== cert.issuer) return false;
  try {
    return cert.verify(cert.publicKey);
  } catch {
    // A key type Node cannot check: the matching names are all we can go by.
    return true;
  }
}

function summarize(cert: X509Certificate): ChainCertificate {
  const subject = nameParts(cert.subject);
  const issuer = nameParts(cert.issuer);
  const key = cert.publicKey;
  const details = key.asymmetricKeyDetails;
  return {
    subjectName: subject.name,
    subjectOrg: subject.org,
    issuerName: issuer.name,
    issuerOrg: issuer.org,
    validFrom: Date.parse(cert.validFrom),
    validTo: Date.parse(cert.validTo),
    isCA: cert.ca,
    keyType: key.asymmetricKeyType ?? 'unknown',
    keyBits: details?.modulusLength,
    keyCurve: details?.namedCurve,
    signatureAlgorithm: cert.signatureAlgorithm,
    sha256: cert.fingerprint256,
    selfSigned: signedByItself(cert),
  };
}

/** One certificate from base64 DER, or undefined when the data is not a certificate. */
function readCertificate(base64Der: string): ChainCertificate | undefined {
  try {
    return summarize(new X509Certificate(Buffer.from(base64Der, 'base64')));
  } catch {
    // Damaged data from the browser: the chain is shown without this certificate.
    return undefined;
  }
}

/** The certificate chain of each origin the recorder asked about, as short summaries. */
export function buildCertificates(events: RawEvent[]): CertificateChain[] {
  const byOrigin = new Map<string, CertificateChain>();
  for (const event of events) {
    if (event.method !== CERTIFICATE_CHAIN_EVENT || byOrigin.size >= MAX_CHAIN_ORIGINS) continue;
    const p = certificateChainEvent.safeParse(event.params);
    if (!p.success || byOrigin.has(p.data.origin)) continue;
    const chain = p.data.chain
      .slice(0, MAX_CHAIN_CERTIFICATES)
      .map(readCertificate)
      .filter((c): c is ChainCertificate => c !== undefined);
    if (chain.length) byOrigin.set(p.data.origin, { origin: p.data.origin, chain });
  }
  return [...byOrigin.values()];
}
