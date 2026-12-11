import { inflateRawSync } from 'node:zlib';
import { XMLParser } from 'fast-xml-parser';

export interface SamlResponseFacts {
  issuer?: string;
  destination?: string;
  audience?: string;
  statusCode?: string;
  notOnOrAfter?: string;
  subject?: string;
  hasSignature: boolean;
  attributes: Record<string, string[]>;
}

export interface SamlRequestFacts {
  issuer?: string;
  assertionConsumerServiceUrl?: string;
}

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  processEntities: false,
});

function child(node: unknown, name: string): unknown {
  if (!node || typeof node !== 'object') return undefined;
  const value = (node as Node)[name];
  return Array.isArray(value) ? value[0] : value;
}

function text(node: unknown): string | undefined {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  const inner = child(node, '#text');
  return typeof inner === 'string' ? inner : undefined;
}

function attr(node: unknown, name: string): string | undefined {
  const value = child(node, `@${name}`);
  return typeof value === 'string' ? value : undefined;
}

function hasKeyDeep(node: unknown, name: string, depth = 0): boolean {
  if (!node || typeof node !== 'object' || depth > 6) return false;
  if (name in (node as Node)) return true;
  return Object.values(node as Node).some((v) => hasKeyDeep(v, name, depth + 1));
}

function readAttributes(statement: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const raw =
    statement && typeof statement === 'object' ? (statement as Node)['Attribute'] : undefined;
  for (const a of Array.isArray(raw) ? raw : raw ? [raw] : []) {
    const name = attr(a, 'Name');
    if (!name) continue;
    const values = (a as Node)['AttributeValue'];
    out[name] = (Array.isArray(values) ? values : [values])
      .map((v) => text(v) ?? '')
      .filter(Boolean);
  }
  return out;
}

export function decodeSamlResponse(base64: string): SamlResponseFacts | null {
  try {
    const xml = Buffer.from(base64, 'base64').toString('utf8');
    if (!xml.includes('Response')) return null;
    const response = child(parser.parse(xml), 'Response');
    if (!response) return null;
    const assertion = child(response, 'Assertion');
    const conditions = child(assertion, 'Conditions');
    return {
      issuer: text(child(response, 'Issuer')) ?? text(child(assertion, 'Issuer')),
      destination: attr(response, 'Destination'),
      audience: text(child(child(conditions, 'AudienceRestriction'), 'Audience')),
      statusCode: attr(child(child(response, 'Status'), 'StatusCode'), 'Value'),
      notOnOrAfter: attr(conditions, 'NotOnOrAfter'),
      subject: text(child(child(assertion, 'Subject'), 'NameID')),
      hasSignature: hasKeyDeep(response, 'Signature'),
      attributes: readAttributes(child(assertion, 'AttributeStatement')),
    };
  } catch {
    return null;
  }
}

/** Decodes a SAML request sent with the redirect binding (deflated, then base64). */
export function decodeSamlRequest(base64: string): SamlRequestFacts | null {
  try {
    const raw = Buffer.from(base64, 'base64');
    let xml: string;
    try {
      xml = inflateRawSync(raw).toString('utf8');
    } catch {
      xml = raw.toString('utf8');
    }
    const request = child(parser.parse(xml), 'AuthnRequest');
    if (!request) return null;
    return {
      issuer: text(child(request, 'Issuer')),
      assertionConsumerServiceUrl: attr(request, 'AssertionConsumerServiceURL'),
    };
  } catch {
    return null;
  }
}
