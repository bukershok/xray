import { hostnameOf } from '../sites';
import { FIRST_ERROR_STATUS } from './labels';
import { hasFlag, type AuthData } from './passkey-decode';
import type { PasskeyView } from './passkey-view';
import type { SignInNote } from './types';

type Note = SignInNote | null;

const LIMITS_NOTE: SignInNote = {
  tone: 'neutral',
  text: 'Known limits: the built-in browser may not support every passkey provider. If no passkey prompt appeared, try the same sign-in in your usual browser. Xray does not record the content of the replies from the site, so the options it sent (challenge, allowed keys, algorithms, timeout) are not shown.',
};

function privateKeyNote(view: PasskeyView): Note {
  if (!view.answer) return null;
  const sent =
    view.answer.ceremony === 'register' ? 'the new public key and a signature' : 'a signature';
  return {
    tone: 'good',
    text: `The private key never left your device: the browser sent only ${sent}. A copy of the signature is useless on another site or for another sign-in.`,
  };
}

function noAnswerNote(view: PasskeyView): Note {
  if (view.answer) return null;
  return {
    tone: 'warn',
    text: 'The site sent the options, but the browser sent no answer. You likely cancelled, or the device had no passkey for this site.',
  };
}

function originNote(view: PasskeyView): Note {
  if (view.originFits !== false || !view.origin || !view.rpId) return null;
  return {
    tone: 'bad',
    text: `Likely a problem: the browser said the origin is ${view.origin} but the site expects ${view.rpId}. The site will likely refuse the answer. Check the rpId and the allowed origins on the server.`,
  };
}

function rpIdNote(view: PasskeyView): Note {
  if (!view.rpIdUnmatched) return null;
  const host = view.origin ? hostnameOf(view.origin) : (view.appHost ?? 'this site');
  return {
    tone: 'warn',
    text: `The device signed for a site name that is not ${host} or one of its parent domains. This is likely a problem, unless the site uses related origins (a list of other sites allowed to use its passkeys).`,
  };
}

function frameNote(view: PasskeyView): Note {
  if (!view.answer?.clientData?.crossOrigin) return null;
  return {
    tone: 'warn',
    text: 'The passkey was used inside a frame from another site (crossOrigin is true). The site must allow this on purpose.',
  };
}

function askedVerificationNote(view: PasskeyView): Note {
  const asked = view.options?.userVerification;
  if (asked === 'preferred') {
    return {
      tone: 'neutral',
      text: "User verification was only 'preferred', so a security key without a PIN would also be accepted.",
    };
  }
  if (asked !== 'discouraged') return null;
  return {
    tone: 'warn',
    text: "User verification was 'discouraged': the site does not ask for your PIN, fingerprint or face.",
  };
}

function verifiedNote(data: AuthData | null | undefined): Note {
  if (!data) return null;
  if (!hasFlag(data, 'UP')) {
    return {
      tone: 'warn',
      text: 'The device did not report that a person was present (the UP flag is off). Most sites refuse this.',
    };
  }
  if (hasFlag(data, 'UV')) return null;
  return {
    tone: 'warn',
    text: "The device did not verify you (no PIN, fingerprint or face): it only checked that someone touched or clicked. If the site needs more, it should ask for 'required' user verification.",
  };
}

function syncNote(data: AuthData | null | undefined): Note {
  if (!data) return null;
  if (hasFlag(data, 'BS')) {
    return {
      tone: 'neutral',
      text: 'The passkey is synced (backup state set): likely iCloud Keychain, Google Password Manager or another password manager.',
    };
  }
  if (hasFlag(data, 'BE')) {
    return { tone: 'neutral', text: 'The passkey can be synced, but it is not backed up yet.' };
  }
  return {
    tone: 'neutral',
    text: 'The passkey is bound to one device (not synced): likely a security key or a device-only passkey. If that device is lost, you need another way in.',
  };
}

const ATTESTATION_WANTS: Record<string, string> = {
  direct: "it wants to know the authenticator's make and model",
  enterprise: 'it wants to identify the exact device, as some companies require',
};

function attestationNote(view: PasskeyView): Note {
  const asked = view.options?.attestation;
  const wants = asked ? ATTESTATION_WANTS[asked] : undefined;
  if (wants)
    return { tone: 'neutral', text: `The server asked for ${asked} attestation: ${wants}.` };
  const format = view.answer?.attestationFormat;
  if (!format || format === 'none') return null;
  return {
    tone: 'neutral',
    text: `The device sent an attestation statement (format "${format}"): proof of its make and model.`,
  };
}

function refusedNote(view: PasskeyView): Note {
  const status = view.answerEx?.response?.status ?? 0;
  if (status < FIRST_ERROR_STATUS) return null;
  return {
    tone: 'bad',
    text: `The site refused the answer (status ${status}). Likely causes: the challenge expired or was already used, the origin or relying party id does not match, or the site does not know this passkey.`,
  };
}

/** Good practice and risks of one passkey ceremony, in plain words. */
export function passkeyNotes(view: PasskeyView): SignInNote[] {
  const data = view.answer?.authData;
  const notes = [
    refusedNote(view),
    originNote(view),
    rpIdNote(view),
    noAnswerNote(view),
    frameNote(view),
    privateKeyNote(view),
    askedVerificationNote(view),
    verifiedNote(data),
    syncNote(data),
    attestationNote(view),
    LIMITS_NOTE,
  ];
  return notes.filter((n): n is SignInNote => n !== null);
}
