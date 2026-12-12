import { describe, expect, it } from 'vitest';
import type { Recording } from '../model';
import { toShareFile } from '../share';
import { fakeRecording, reportFor } from './fake-session';
import { PASSKEY_STAGE, STAGE } from './labels';
import { readCbor } from './passkey-cbor';
import { decodeClientData } from './passkey-decode';
import { b64url, passkeySecrets } from './passkey-fake';
import {
  PASSKEY_SCENARIOS,
  passkeyCancelledThenPassword,
  passkeyClerkForm,
  passkeyDirectAttestation,
  passkeyRegistration,
  passkeySignIn,
  passkeySyncedHanko,
  passkeyWrongOrigin,
} from './passkey-scenarios';
import type { SignInFlow } from './types';

function fact(flow: SignInFlow | undefined, label: string): string | undefined {
  return flow?.facts.find((f) => f.label === label)?.value;
}

function notes(flow: SignInFlow | undefined, tone: string): string[] {
  return (flow?.notes ?? []).filter((n) => n.tone === tone).map((n) => n.text);
}

function only(recording: Recording): SignInFlow | undefined {
  const { flows } = reportFor(recording);
  expect(flows).toHaveLength(1);
  return flows[0];
}

describe('passkey explainer', () => {
  it('explains a new passkey, with the options the page asked for', () => {
    const recording = passkeyRegistration();
    const flow = only(recording);
    expect(flow?.protocol).toBe('passkey');
    expect(flow?.title).toBe('Passkey (WebAuthn): a new passkey was created');
    expect(flow?.appHost).toBe('shop.example.com');
    expect(flow?.providerHost).toBeUndefined();
    expect(flow?.stages.map((s) => s.label)).toEqual([
      PASSKEY_STAGE.options,
      PASSKEY_STAGE.create,
      PASSKEY_STAGE.answer,
      PASSKEY_STAGE.save,
    ]);
    const ids = recording.exchanges.map((ex) => ex.id);
    expect(flow?.stages.map((s) => s.exchangeIds)).toEqual([[ids[1]], [], [ids[2]], [ids[2]]]);
    expect(fact(flow, 'Relying party id (the site)')).toBe(
      'example.com (matches what the device signed)',
    );
    expect(fact(flow, 'Browser said')).toBe('webauthn.create');
    expect(fact(flow, 'Origin (from the browser)')).toBe('https://shop.example.com');
    expect(fact(flow, 'Flags from the device')).toBe('UP, UV, BE, AT');
    expect(fact(flow, 'Synced passkey')).toBe('no, but it can be');
    expect(fact(flow, 'Attestation format')).toBe('none');
    expect(fact(flow, 'Key algorithm')).toBe('ES256 (-7)');
    expect(fact(flow, 'Authenticator type')).toBe('platform (built into this device)');
    expect(fact(flow, 'Transports')).toBe('internal, hybrid');
    expect(fact(flow, 'Discoverable passkey')).toBe('yes');
    expect(fact(flow, 'Discoverable passkey asked')).toBe('required');
    expect(fact(flow, 'User verification asked')).toBe('required');
    expect(notes(flow, 'good')[0]).toContain('private key never left your device');
    expect(notes(flow, 'bad')).toEqual([]);
    expect(notes(flow, 'warn')).toEqual([]);
    expect(flow?.notes.at(-1)?.text).toContain('built-in browser may not support');
  });

  it('explains a sign-in with only "preferred" verification and no PIN', () => {
    const flow = only(passkeySignIn());
    expect(flow?.title).toBe('Passkey (WebAuthn): sign-in with a passkey');
    expect(flow?.stages.map((s) => s.label)).toEqual([
      PASSKEY_STAGE.options,
      PASSKEY_STAGE.use,
      PASSKEY_STAGE.answer,
      PASSKEY_STAGE.signIn,
    ]);
    expect(flow?.stages[1]?.explanation).toContain('not on the network');
    expect(flow?.stages[3]?.explanation).toContain('shop_session');
    expect(fact(flow, 'User verified (PIN, fingerprint or face)')).toBe('no');
    expect(fact(flow, 'Sign count')).toBe('7');
    expect(fact(flow, 'User handle sent')).toBe('yes');
    expect(fact(flow, 'Synced passkey')).toBe('no: it stays on one device or key');
    expect(notes(flow, 'neutral').some((t) => t.includes("only 'preferred'"))).toBe(true);
    expect(notes(flow, 'warn').some((t) => t.includes('did not verify you'))).toBe(true);
  });

  it('flags an origin that does not belong to the relying party id', () => {
    const flow = only(passkeyWrongOrigin());
    expect(fact(flow, 'Relying party id (the site)')).toBe(
      'example.com (matches what the device signed)',
    );
    const bad = notes(flow, 'bad');
    expect(bad).toContain(
      'Likely a problem: the browser said the origin is http://localhost:3000 but the site expects example.com. The site will likely refuse the answer. Check the rpId and the allowed origins on the server.',
    );
    expect(bad.some((t) => t.includes('refused the answer (status 401)'))).toBe(true);
    expect(flow?.stages[3]?.explanation).toBe('The site refused the answer (status 401).');
  });

  it('explains direct attestation from a security key', () => {
    const flow = only(passkeyDirectAttestation());
    expect(flow?.title).toContain('new passkey');
    expect(fact(flow, 'Attestation asked')).toBe('direct');
    expect(fact(flow, 'Attestation format')).toBe('packed');
    expect(fact(flow, 'Relying party id (the site)')).toContain('shop.example.com');
    expect(fact(flow, 'Authenticator type')).toBe('cross-platform (a security key or a phone)');
    const neutral = notes(flow, 'neutral');
    expect(neutral).toContain(
      "The server asked for direct attestation: it wants to know the authenticator's make and model.",
    );
    expect(neutral.some((t) => t.includes('bound to one device'))).toBe(true);
  });

  it('names a synced passkey and the passkey service that ran it', () => {
    const flow = only(passkeySyncedHanko());
    expect(flow?.vendor?.id).toBe('hanko');
    expect(flow?.appHost).toBe('notes.example.org');
    expect(flow?.providerHost).toBe('passkeys.hanko.io');
    expect(fact(flow, 'Synced passkey')).toBe('yes');
    expect(fact(flow, 'Relying party id (the site)')).toContain('notes.example.org');
    expect(notes(flow, 'neutral').some((t) => t.includes('iCloud Keychain'))).toBe(true);
  });

  it('keeps a cancelled passkey apart from the password typed after it', () => {
    const { flows } = reportFor(passkeyCancelledThenPassword());
    expect(flows.map((f) => f.protocol)).toEqual(['passkey', 'password']);
    expect(flows[0]?.title).toBe('Passkey (WebAuthn): options sent, no answer seen');
    expect(flows[0]?.stages.map((s) => s.label)).toEqual([
      PASSKEY_STAGE.options,
      PASSKEY_STAGE.use,
    ]);
    expect(notes(flows[0], 'warn').some((t) => t.includes('no answer'))).toBe(true);
    expect(flows[1]?.stages.map((s) => s.label)).toEqual([STAGE.signIn]);
  });

  it('finds the answer inside a form field, as Clerk sends it', () => {
    const flow = only(passkeyClerkForm());
    expect(flow?.protocol).toBe('passkey');
    expect(flow?.vendor?.id).toBe('clerk');
    expect(fact(flow, 'Synced passkey')).toBe('yes');
  });

  it('ignores pages and scripts that only have passkey words in their names', () => {
    const recording = fakeRecording([
      { url: 'https://shop.example.com/help/passkeys/start' },
      { url: 'https://shop.example.com/js/webauthn-start.js', resourceType: 'Script' },
    ]);
    expect(reportFor(recording).flows).toEqual([]);
  });
});

describe('passkey decoding', () => {
  it('reads client data without keeping the challenge', () => {
    const value = b64url(
      JSON.stringify({ type: 'webauthn.get', origin: 'https://a.test', challenge: 'planted-x' }),
    );
    expect(decodeClientData(value)).toEqual({ type: 'webauthn.get', origin: 'https://a.test' });
    expect(decodeClientData('not base64 !')).toBeNull();
  });

  it('gives up on CBOR that ends early', () => {
    expect(readCbor(new Uint8Array([0xa1, 0x63]))).toBeNull();
  });
});

describe('passkey canary', () => {
  function secretsOf(recording: Recording): string[] {
    return recording.exchanges.flatMap((ex) => {
      const body = ex.postData ?? '';
      const parsed = body.startsWith('{')
        ? JSON.parse(body)
        : Object.fromEntries(new URLSearchParams(body));
      return passkeySecrets(parsed).filter((v) => v.length > 2);
    });
  }

  it.each(Object.entries(PASSKEY_SCENARIOS))(
    '%s: no passkey secret reaches the report',
    (_n, make) => {
      const recording = make();
      const text = JSON.stringify(reportFor(recording));
      const leaked = secretsOf(recording).filter((v) => text.includes(v));
      expect(leaked).toEqual([]);
      expect(text).not.toContain('planted');
      expect(text).not.toContain('dana@example.com');
    },
  );

  it('the canary finds the planted challenge, ids, signatures and user handles', () => {
    const found = Object.values(PASSKEY_SCENARIOS).flatMap((make) => secretsOf(make()));
    const decoded = found.map((v) => Buffer.from(v, 'base64url').toString());
    for (const word of ['challenge', 'credential', 'signature', 'user-handle']) {
      expect(decoded.some((v) => v.includes(`planted-${word}`))).toBe(true);
    }
  });

  it('a shared file of a passkey session keeps no planted value', () => {
    const shared = toShareFile(passkeySignIn()).text;
    const leaked = secretsOf(passkeySignIn()).filter((v) => shared.includes(v));
    expect(leaked).toEqual([]);
  });
});
