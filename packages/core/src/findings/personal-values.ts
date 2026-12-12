import { decodeJwt } from '../decode';
import { classifyField, isSignInSecret } from '../masking';
import { isTrackerHost } from '../knowledge';
import type { Exchange, Recording } from '../model';
import { hostnameOf } from '../sites';
import { bodyFields, urlValues } from './carried-values';
import { knownSecrets } from './known-secrets';

export type PersonalKind = 'email' | 'phone';

/** An email address or phone number of the person, from where it was first seen. */
export interface PersonalValue {
  kind: PersonalKind;
  value: string;
  /** Where it came from, for evidence: e.g. "the sign-in form" or "the id_token claims". */
  source: string;
  exchangeId?: string;
}

const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const PHONE = /^\+?[\d\s().-]+$/;
/** Phone numbers have at least this many digits; fewer is a code or a count. */
const MIN_PHONE_DIGITS = 8;
const EMAIL_CLAIMS = ['email', 'upn', 'preferred_username'];
/** Field names that hold a phone number, or a sign-in name that can be one. Not account or card. */
const PHONE_FIELD = /phone|mobile|msisdn|(^|[^a-z])tel([^a-z]|$)|identifier|user|login/i;

export function digitsOf(value: string): string {
  return value.replace(/\D/g, '');
}

function classify(value: string, allowPhone: boolean): PersonalKind | null {
  if (EMAIL.test(value)) return 'email';
  if (allowPhone && PHONE.test(value) && digitsOf(value).length >= MIN_PHONE_DIGITS) return 'phone';
  return null;
}

function fromExchange(ex: Exchange): PersonalValue[] {
  const out: PersonalValue[] = [];
  // What an analytics call carries is what we check, not where the person's data comes from.
  if (isTrackerHost(hostnameOf(ex.url))) return out;
  const add = (pairs: Array<[string, string]>, source: string, allowPhone: boolean) => {
    for (const [name, value] of pairs) {
      const kind =
        classifyField(name) === 'person'
          ? classify(value, allowPhone && PHONE_FIELD.test(name))
          : null;
      if (kind) out.push({ kind, value, source, exchangeId: ex.id });
    }
  };
  // Phone numbers only from what the person typed into a form, where the field name says so.
  const fields = ex.method === 'GET' ? [] : bodyFields(ex.postData);
  const signIn = fields.some(([name]) => isSignInSecret(name));
  add(fields, signIn ? 'the sign-in form' : 'a form', true);
  add(urlValues(ex.url), 'an address', false);
  return out;
}

function fromJwts(recording: Recording): PersonalValue[] {
  return knownSecrets(recording)
    .filter((s) => s.kind === 'jwt')
    .flatMap((s) => {
      const claims = decodeJwt(s.value)?.payload ?? {};
      return EMAIL_CLAIMS.map((c) => claims[c])
        .filter((v): v is string => typeof v === 'string' && EMAIL.test(v))
        .map((value) => ({
          kind: 'email' as const,
          value,
          source: `the claims of the ${s.name} token`,
          exchangeId: s.exchangeId,
        }));
    });
}

/** The person's email addresses and phone numbers seen in the session, once per value. */
export function personalValues(recording: Recording): PersonalValue[] {
  const all = [...recording.exchanges.flatMap(fromExchange), ...fromJwts(recording)];
  const seen = new Set<string>();
  return all.filter((p) => {
    const key = p.value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
