// Test support: synthetic passkey (WebAuthn) sessions. Secret values carry the word "planted" so
// the canary test can prove they never reach the report.
import type { Recording } from '../model';
import { fakeRecording } from './fake-session';
import { assertionBody, bytes, registrationBody } from './passkey-fake';

const APP = 'https://shop.example.com';
const RP_ID = 'example.com';
const NOTES = 'https://notes.example.org';
const HANKO = 'https://passkeys.hanko.io/t-1';
const ES256 = -7;
const SIGN_COUNT = 7;
const UNAUTHORIZED = 401;

const json = (value: unknown): string => JSON.stringify(value);

/** A new synced-capable passkey on the shop's own site, with the options request it made. */
export function passkeyRegistration(): Recording {
  const selection = {
    residentKey: 'required',
    userVerification: 'required',
    authenticatorAttachment: 'platform',
  };
  const body = registrationBody({
    rpId: RP_ID,
    origin: APP,
    challenge: 'planted-challenge-r1',
    credentialId: 'planted-credential-r1',
    flags: ['UP', 'UV', 'BE'],
    format: 'none',
    alg: ES256,
    attachment: 'platform',
    transports: ['internal', 'hybrid'],
    discoverable: true,
  });
  return fakeRecording([
    { url: `${APP}/account/security` },
    {
      url: `${APP}/webauthn/register/begin`,
      resourceType: 'Fetch',
      postData: json({ username: 'dana@example.com', authenticatorSelection: selection }),
    },
    { url: `${APP}/webauthn/register/finish`, resourceType: 'Fetch', postData: json(body) },
  ]);
}

/** Sign-in where the site only "prefers" verification and the device checked presence only. */
export function passkeySignIn(): Recording {
  const body = assertionBody({
    rpId: RP_ID,
    origin: APP,
    challenge: 'planted-challenge-s1',
    credentialId: 'planted-credential-s1',
    userHandle: 'planted-user-handle-s1',
    flags: ['UP'],
    signCount: SIGN_COUNT,
  });
  return fakeRecording([
    { url: `${APP}/login` },
    {
      url: `${APP}/webauthn/login/begin`,
      resourceType: 'Fetch',
      postData: json({ userVerification: 'preferred' }),
    },
    {
      url: `${APP}/webauthn/login/finish`,
      resourceType: 'Fetch',
      postData: json(body),
      sets: ['shop_session'],
    },
  ]);
}

/** A local test page signs for the real site: the origin does not belong to the rpId. */
export function passkeyWrongOrigin(): Recording {
  const body = assertionBody({
    rpId: RP_ID,
    origin: 'http://localhost:3000',
    challenge: 'planted-challenge-o1',
    credentialId: 'planted-credential-o1',
    flags: ['UP', 'UV'],
  });
  return fakeRecording([
    { url: `${APP}/webauthn/login/begin`, resourceType: 'Fetch', postData: '{}' },
    {
      url: `${APP}/webauthn/login/finish`,
      resourceType: 'Fetch',
      postData: json(body),
      status: UNAUTHORIZED,
    },
  ]);
}

/** FIDO server style: the page asks for direct attestation and a security key answers. */
export function passkeyDirectAttestation(): Recording {
  const attStmt = new Map<string, number | Uint8Array | Uint8Array[]>([
    ['alg', ES256],
    ['sig', bytes('planted-attestation-signature')],
    ['x5c', [bytes('planted-attestation-certificate')]],
  ]);
  const body = registrationBody({
    rpId: 'shop.example.com',
    origin: APP,
    challenge: 'planted-challenge-a1',
    credentialId: 'planted-credential-a1',
    flags: ['UP', 'UV'],
    format: 'packed',
    attStmt,
    attachment: 'cross-platform',
    transports: ['usb', 'nfc'],
  });
  const ask = {
    username: 'dana@example.com',
    displayName: 'Dana Planted',
    authenticatorSelection: { userVerification: 'required' },
    attestation: 'direct',
  };
  return fakeRecording([
    { url: `${APP}/attestation/options`, resourceType: 'XHR', postData: json(ask) },
    { url: `${APP}/attestation/result`, resourceType: 'XHR', postData: json(body) },
  ]);
}

/** A synced passkey, with the ceremony run by Hanko's Passkey API for a notes app. */
export function passkeySyncedHanko(): Recording {
  const body = assertionBody({
    rpId: 'notes.example.org',
    origin: NOTES,
    challenge: 'planted-challenge-h1',
    credentialId: 'planted-credential-h1',
    userHandle: 'planted-user-handle-h1',
    flags: ['UP', 'UV', 'BE', 'BS'],
  });
  return fakeRecording([
    { url: `${NOTES}/login` },
    { url: `${HANKO}/login/initialize`, resourceType: 'Fetch', postData: '{}' },
    { url: `${HANKO}/login/finalize`, resourceType: 'Fetch', postData: json(body) },
    { url: `${NOTES}/api/session`, resourceType: 'Fetch', sets: ['notes_session'] },
  ]);
}

/** The person cancels the passkey prompt and types a password on the same site instead. */
export function passkeyCancelledThenPassword(): Recording {
  return fakeRecording([
    { url: `${APP}/login` },
    { url: `${APP}/webauthn/login/begin`, resourceType: 'Fetch', postData: '{}' },
    {
      url: `${APP}/login`,
      postData: 'email=dana%40example.com&password=planted-password-p1',
      redirectTo: `${APP}/orders`,
      sets: ['shop_session'],
    },
    { url: `${APP}/orders`, hop: true },
  ]);
}

/** Clerk posts the answer as JSON text inside a form field. */
export function passkeyClerkForm(): Recording {
  const credential = assertionBody({
    rpId: 'shop.example.com',
    origin: APP,
    challenge: 'planted-challenge-c1',
    credentialId: 'planted-credential-c1',
    userHandle: 'planted-user-handle-c1',
    flags: ['UP', 'UV', 'BE', 'BS'],
  });
  const form = new URLSearchParams({
    strategy: 'passkey',
    public_key_credential: json(credential),
  });
  return fakeRecording([
    {
      url: 'https://clerk.shop.example.com/v1/client/sign_ins/sia_1/attempt_first_factor',
      resourceType: 'Fetch',
      postData: form.toString(),
    },
  ]);
}

export const PASSKEY_SCENARIOS = {
  passkeyRegistration,
  passkeySignIn,
  passkeyWrongOrigin,
  passkeyDirectAttestation,
  passkeySyncedHanko,
  passkeyCancelledThenPassword,
  passkeyClerkForm,
};
