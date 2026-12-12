// Reads request bodies of passkey sign-ins. Sites wrap the browser's answer in many ways: plain
// JSON, under "response", inside another object, or as a JSON text in a form field.
import { z } from 'zod';
import { parseFormBody } from '../decode';
import type { Exchange } from '../model';

export type Fields = Record<string, unknown>;

const fieldsSchema = z.record(z.string(), z.unknown());
const textList = z.array(z.string());
/** Wrappers seen in the wild are two or three levels deep. */
const MAX_BODY_DEPTH = 4;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON: the caller treats it as a body without fields.
    return null;
  }
}

/** An object's fields, also when the object is written as JSON text. */
export function asFields(value: unknown): Fields | null {
  const parsed =
    typeof value === 'string' && value.trimStart().startsWith('{') ? parseJson(value) : value;
  const result = fieldsSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

/** The fields of a JSON or form body. */
export function bodyFields(ex: Exchange): Fields | null {
  const body = ex.postData;
  if (!body) return null;
  const form = parseFormBody(body);
  return form ? Object.fromEntries(form) : asFields(body);
}

export function textOf(fields: Fields, names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = fields[name];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

export function numberOf(fields: Fields, name: string): number | undefined {
  const value = fields[name];
  return typeof value === 'number' ? value : undefined;
}

export function booleanOf(fields: Fields, name: string): boolean | undefined {
  const value = fields[name];
  return typeof value === 'boolean' ? value : undefined;
}

export function textsOf(fields: Fields, name: string): string[] {
  const result = textList.safeParse(fields[name]);
  return result.success ? result.data : [];
}

/** A value from a fixed list. Anything else is dropped, so free text never reaches the report. */
export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === value);
}

/** Field names of the browser's answer. Okta uses the short names. */
export const NAMES = {
  clientData: ['clientDataJSON', 'clientData'],
  attestation: ['attestationObject', 'attestation'],
  authData: ['authenticatorData'],
  signature: ['signature', 'signatureData'],
  userHandle: ['userHandle'],
} as const;

/** The credential (id, type, extras) and its response (clientDataJSON and the rest). */
export interface FoundCredential {
  outer: Fields;
  inner: Fields;
}

function isAnswer(fields: Fields): boolean {
  if (!textOf(fields, NAMES.clientData)) return false;
  const signed = textOf(fields, NAMES.authData) && textOf(fields, NAMES.signature);
  return !!textOf(fields, NAMES.attestation) || !!signed;
}

/** Finds the browser's passkey answer anywhere in a body, a few levels deep. */
export function findCredential(fields: Fields, depth = 0, parent?: Fields): FoundCredential | null {
  if (isAnswer(fields)) return { outer: parent ?? fields, inner: fields };
  if (depth >= MAX_BODY_DEPTH) return null;
  for (const value of Object.values(fields)) {
    const child = asFields(value);
    const found = child ? findCredential(child, depth + 1, fields) : null;
    if (found) return found;
  }
  return null;
}
