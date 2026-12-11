import { deflateRawSync, inflateRawSync } from 'node:zlib';
import {
  MASK,
  maskEmail,
  maskSecret,
  scrubText,
  JWT_SIGNATURE_MARK,
  type MaskSummary,
} from './secrets';

const SIGNATURE = /(<(?:[\w-]+:)?SignatureValue[^>]*>)[\s\S]*?(<\/(?:[\w-]+:)?SignatureValue>)/g;
// The person: their id, and every attribute the login provider sends about them.
const PERSON =
  /(<(?:[\w-]+:)?(?:NameID|AttributeValue)\b[^>]*>)([^<]*)(<\/(?:[\w-]+:)?(?:NameID|AttributeValue)>)/g;

function maskXml(xml: string, summary: MaskSummary): string {
  const masked = xml
    .replace(SIGNATURE, `$1${JWT_SIGNATURE_MARK}$2`)
    .replace(PERSON, (_m, open: string, value: string, close: string) => {
      const hidden = value.includes('@') ? maskEmail(value.trim()) : value.trim() ? MASK : value;
      return `${open}${hidden}${close}`;
    });
  return scrubText(masked, summary);
}

/**
 * Removes signature values and everything about the person from a base64 SAML message, keeping
 * the rest readable. Handles both the plain form (POST) and the deflated form (redirect).
 */
export function maskSamlMessage(base64: string, summary: MaskSummary): string {
  summary.tokens++;
  try {
    const raw = Buffer.from(base64, 'base64');
    const plain = raw.toString('utf8');
    if (plain.trimStart().startsWith('<')) {
      return Buffer.from(maskXml(plain, summary), 'utf8').toString('base64');
    }
    const inflated = inflateRawSync(raw).toString('utf8');
    if (!inflated.trimStart().startsWith('<')) return maskSecret(base64);
    return deflateRawSync(Buffer.from(maskXml(inflated, summary), 'utf8')).toString('base64');
  } catch {
    // Not a SAML message we can read: hide all of it.
    return maskSecret(base64);
  }
}
