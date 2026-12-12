import type { AuthData } from './passkey-decode';
import { hasFlag, type FlagName } from './passkey-decode';
import type { PasskeyAnswer, PasskeyOptions } from './passkey-signals';
import type { PasskeyView } from './passkey-view';
import { yesNo } from './labels';
import type { SignInFact } from './types';

/** COSE algorithm numbers (IANA registry) that passkeys use. */
export const COSE_ALGORITHMS: Record<number, string> = {
  [-7]: 'ES256',
  [-8]: 'EdDSA',
  [-35]: 'ES384',
  [-36]: 'ES512',
  [-37]: 'PS256',
  [-257]: 'RS256',
  [-258]: 'RS384',
  [-259]: 'RS512',
  [-65535]: 'RS1',
};

const ATTACHMENT_TEXT: Record<string, string> = {
  platform: 'platform (built into this device)',
  'cross-platform': 'cross-platform (a security key or a phone)',
};

const FLAG_ORDER: FlagName[] = ['UP', 'UV', 'BE', 'BS', 'AT', 'ED'];

type Facts = SignInFact[];

function add(facts: Facts, label: string, value: string | undefined): void {
  if (value) facts.push({ label, value });
}

export function algorithmName(alg: number | undefined): string | undefined {
  if (alg === undefined) return undefined;
  const name = COSE_ALGORITHMS[alg];
  return name ? `${name} (${alg})` : `algorithm ${alg}`;
}

function syncedText(data: AuthData): string {
  if (hasFlag(data, 'BS')) return 'yes';
  return hasFlag(data, 'BE') ? 'no, but it can be' : 'no: it stays on one device or key';
}

function flagFacts(facts: Facts, data: AuthData, answer: PasskeyAnswer): void {
  const set = FLAG_ORDER.filter((name) => hasFlag(data, name));
  add(facts, 'Flags from the device', set.length ? set.join(', ') : 'none');
  add(facts, 'User present (touch or click)', yesNo(hasFlag(data, 'UP')));
  add(facts, 'User verified (PIN, fingerprint or face)', yesNo(hasFlag(data, 'UV')));
  add(facts, 'Synced passkey', syncedText(data));
  if (answer.ceremony === 'sign-in') add(facts, 'Sign count', String(data.signCount));
}

function answerFacts(facts: Facts, view: PasskeyView, answer: PasskeyAnswer): void {
  const clientData = answer.clientData;
  add(facts, 'Browser said', clientData?.type ?? 'not readable');
  if (clientData) add(facts, 'Origin (from the browser)', view.origin ?? 'not a web address');
  if (clientData?.crossOrigin !== undefined) {
    add(facts, 'Inside a frame from another site', yesNo(clientData.crossOrigin));
  }
  if (answer.authData) flagFacts(facts, answer.authData, answer);
  else add(facts, 'Device data', 'not readable');
  add(facts, 'Attestation format', answer.attestationFormat);
  const alg = answer.authData?.algorithm ?? answer.publicKeyAlgorithm;
  add(facts, 'Key algorithm', algorithmName(alg));
  add(facts, 'Authenticator type', answer.attachment && ATTACHMENT_TEXT[answer.attachment]);
  add(facts, 'Transports', answer.transports.join(', '));
  if (answer.discoverable !== undefined) {
    add(facts, 'Discoverable passkey', yesNo(answer.discoverable));
  }
  if (answer.ceremony === 'sign-in') add(facts, 'User handle sent', yesNo(answer.hasUserHandle));
}

function optionFacts(facts: Facts, options: PasskeyOptions): void {
  add(facts, 'User verification asked', options.userVerification);
  add(facts, 'Discoverable passkey asked', options.residentKey);
  add(facts, 'Attestation asked', options.attestation);
  add(facts, 'Authenticator type asked', options.attachment && ATTACHMENT_TEXT[options.attachment]);
}

const RP_SOURCE_TEXT = {
  device: 'matches what the device signed',
  options: 'from the options request',
} as const;

function rpIdText(view: PasskeyView): string | undefined {
  if (view.rpId && view.rpIdFrom) return `${view.rpId} (${RP_SOURCE_TEXT[view.rpIdFrom]})`;
  return view.rpIdUnmatched ? 'not known: it is none of the hosts in this session' : undefined;
}

/** Facts about one passkey ceremony. Never a challenge, key, id, signature or user handle. */
export function passkeyFacts(view: PasskeyView): SignInFact[] {
  const facts: Facts = [];
  const ceremony = view.ceremony === 'register' ? 'create a new passkey (registration)' : undefined;
  add(facts, 'Ceremony', ceremony ?? (view.ceremony ? 'sign in with a passkey' : 'not known'));
  add(facts, 'Relying party id (the site)', rpIdText(view));
  if (view.options) optionFacts(facts, view.options);
  if (view.answer) answerFacts(facts, view, view.answer);
  const status = view.answerEx?.response?.status;
  if (status) add(facts, 'Site answered', `status ${status}`);
  return facts;
}
