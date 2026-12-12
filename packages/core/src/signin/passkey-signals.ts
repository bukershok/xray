// Finds the two network steps of a passkey (WebAuthn) ceremony: the request for the options and
// the post of the browser's signed answer. The device's own work in between is not on the network.
import type { Exchange } from '../model';
import { hostnameOf, pathOf } from '../sites';
import {
  asFields,
  bodyFields,
  booleanOf,
  findCredential,
  NAMES,
  numberOf,
  oneOf,
  textOf,
  textsOf,
  type Fields,
  type FoundCredential,
} from './passkey-body';
import {
  decodeAttestation,
  decodeAuthData,
  decodeClientData,
  type AuthData,
  type ClientData,
} from './passkey-decode';
import { isBackgroundCall } from './params';

export type Ceremony = 'register' | 'sign-in';

const LEVELS = ['required', 'preferred', 'discouraged'] as const;
const CONVEYANCE = ['none', 'indirect', 'direct', 'enterprise'] as const;
const ATTACHMENTS = ['platform', 'cross-platform'] as const;
const TRANSPORTS = ['usb', 'nfc', 'ble', 'smart-card', 'hybrid', 'internal'] as const;
const FORMATS = [
  'none',
  'packed',
  'tpm',
  'android-key',
  'android-safetynet',
  'fido-u2f',
  'apple',
  'compound',
] as const;
/** An rpId is a host name. Anything else is not shown. */
const HOST_NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

/** What the page asked for in its options request. Most sites send nothing; the server decides. */
export interface PasskeyOptions {
  ceremony?: Ceremony;
  rpId?: string;
  userVerification?: (typeof LEVELS)[number];
  residentKey?: (typeof LEVELS)[number];
  attestation?: (typeof CONVEYANCE)[number];
  attachment?: (typeof ATTACHMENTS)[number];
}

/** What the browser's answer shows, with every secret value left out. */
export interface PasskeyAnswer {
  ceremony: Ceremony;
  clientData: ClientData | null;
  authData: AuthData | null;
  /** Only for a new passkey: how the device proves its make and model. */
  attestationFormat?: string;
  attachment?: string;
  transports: string[];
  /** The credProps extension: true when the passkey can be found without a user name. */
  discoverable?: boolean;
  /** The COSE algorithm the browser reported for the new key. */
  publicKeyAlgorithm?: number;
  hasUserHandle: boolean;
}

// Passkey bodies are nested JSON; their values are never read as parameters, so params is empty.
export interface PasskeyOptionsSignal {
  kind: 'passkey-options';
  ex: Exchange;
  params: URLSearchParams;
  options: PasskeyOptions;
}

export interface PasskeyAnswerSignal {
  kind: 'passkey-answer';
  ex: Exchange;
  params: URLSearchParams;
  answer: PasskeyAnswer;
}

const PASSKEY_WORD = /webauthn|passkey|fido|attestation|assertion/;
const OPTIONS_WORD = /begin|start|options|challenge|init|prepare|generate/;
/** SimpleWebAuthn's example paths name no passkey word. */
const SIMPLEWEBAUTHN = /generate-(registration|authentication)-options/;
const REGISTER_WORD = /regist|attestation|create|enrol|signup|sign-up|append/;
const SIGN_IN_WORD = /login|log-in|signin|sign-in|authenticat|assertion/;

function ceremonyOfPath(path: string): Ceremony | undefined {
  const register = REGISTER_WORD.test(path);
  const signIn = SIGN_IN_WORD.test(path);
  if (register === signIn) return undefined;
  return register ? 'register' : 'sign-in';
}

function readOptions(fields: Fields | null, ceremony: Ceremony | undefined): PasskeyOptions {
  const root = asFields(fields?.['publicKey']) ?? fields ?? {};
  const selection = asFields(root['authenticatorSelection']) ?? {};
  const rpId = textOf(root, ['rpId']) ?? textOf(asFields(root['rp']) ?? {}, ['id']);
  const requireKey = booleanOf(selection, 'requireResidentKey') ? 'required' : undefined;
  return {
    ceremony,
    rpId: rpId && HOST_NAME.test(rpId) ? rpId.toLowerCase() : undefined,
    userVerification: oneOf(selection['userVerification'] ?? root['userVerification'], LEVELS),
    residentKey: oneOf(selection['residentKey'], LEVELS) ?? requireKey,
    attestation: oneOf(root['attestation'], CONVEYANCE),
    attachment: oneOf(selection['authenticatorAttachment'], ATTACHMENTS),
  };
}

function optionsSignal(ex: Exchange): PasskeyOptionsSignal | null {
  if (!isBackgroundCall(ex) && ex.method !== 'POST') return null;
  const path = pathOf(ex.url).toLowerCase();
  // Some passkey services name it in the host only, e.g. passkeys.hanko.io/<tenant>/login/initialize.
  const named = PASSKEY_WORD.test(`${hostnameOf(ex.url)}${path}`) && OPTIONS_WORD.test(path);
  if (!named && !SIMPLEWEBAUTHN.test(path)) return null;
  const options = readOptions(bodyFields(ex), ceremonyOfPath(path));
  return { kind: 'passkey-options', ex, params: new URLSearchParams(), options };
}

function ceremonyOf(clientData: ClientData | null, inner: Fields): Ceremony {
  if (clientData?.type === 'webauthn.create') return 'register';
  if (clientData?.type === 'webauthn.get') return 'sign-in';
  return textOf(inner, NAMES.attestation) ? 'register' : 'sign-in';
}

function readAnswer({ outer, inner }: FoundCredential): PasskeyAnswer {
  const clientData = decodeClientData(textOf(inner, NAMES.clientData) ?? '');
  const attestationText = textOf(inner, NAMES.attestation);
  const attestation = attestationText ? decodeAttestation(attestationText) : null;
  const authText = textOf(inner, NAMES.authData);
  const extensions = asFields(outer['clientExtensionResults']) ?? {};
  return {
    ceremony: ceremonyOf(clientData, inner),
    clientData,
    authData: (authText ? decodeAuthData(authText) : null) ?? attestation?.authData ?? null,
    attestationFormat: attestation ? (oneOf(attestation.format, FORMATS) ?? 'other') : undefined,
    attachment: oneOf(outer['authenticatorAttachment'], ATTACHMENTS),
    transports: textsOf(inner, 'transports').filter((t) => oneOf(t, TRANSPORTS)),
    discoverable: booleanOf(asFields(extensions['credProps']) ?? {}, 'rk'),
    publicKeyAlgorithm: numberOf(inner, 'publicKeyAlgorithm'),
    hasUserHandle: !!textOf(inner, NAMES.userHandle),
  };
}

/** A passkey step: the browser's signed answer, or the request for the options. */
export function passkeySignal(ex: Exchange): PasskeyOptionsSignal | PasskeyAnswerSignal | null {
  const fields = ex.method === 'POST' ? bodyFields(ex) : null;
  const found = fields ? findCredential(fields) : null;
  if (found) {
    return { kind: 'passkey-answer', ex, params: new URLSearchParams(), answer: readAnswer(found) };
  }
  return optionsSignal(ex);
}
