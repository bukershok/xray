import type { Exchange } from '../model';
import type { Draft } from './drafts';
import { FIRST_ERROR_STATUS, PASSKEY_STAGE } from './labels';
import { hasFlag } from './passkey-decode';
import { passkeyFacts } from './passkey-facts';
import { passkeyNotes } from './passkey-notes';
import { passkeyView, type PasskeyView } from './passkey-view';
import { where } from './params';
import { stage } from './stages';
import type { SignInFlow, SignInStage } from './types';

function optionsStage(view: PasskeyView): SignInStage {
  const first = view.optionsEx[0];
  const text = first
    ? `The page asked ${where(first.url)} for the passkey options: a one-time challenge and the site's rules for the passkey.`
    : 'Xray saw no separate request for the options. They were likely built into the page.';
  return stage(PASSKEY_STAGE.options, text, view.optionsEx);
}

function unlockText(view: PasskeyView): string {
  const data = view.answer?.authData;
  if (!view.answer) {
    return ' No answer came back: you likely cancelled, or the device had no passkey for this site.';
  }
  if (!data) return '';
  return hasFlag(data, 'UV')
    ? ' You unlocked it with a PIN, fingerprint or face.'
    : ' Only a touch or click was checked, not a PIN, fingerprint or face.';
}

function deviceStage(view: PasskeyView): SignInStage {
  const register = view.ceremony === 'register';
  const label = register ? PASSKEY_STAGE.create : PASSKEY_STAGE.use;
  const work = !view.answer
    ? `Your device was asked to ${register ? 'create' : 'use'} a passkey.`
    : register
      ? 'Your device made a new key pair and kept the private key.'
      : 'Your device signed the challenge with the private key it keeps.';
  const text = `${work} This happens on your device, not on the network, so there is no step to show.${unlockText(view)}`;
  return stage(label, text, []);
}

function answerStage(ex: Exchange, view: PasskeyView): SignInStage {
  const what =
    view.ceremony === 'register'
      ? 'the new public key and the signed challenge'
      : 'the signed challenge';
  return stage(PASSKEY_STAGE.answer, `The browser sent ${what} to ${where(ex.url)}.`, [ex]);
}

function resultText(ex: Exchange): string {
  const status = ex.response?.status;
  if (!status) return 'Xray saw no answer from the site.';
  if (status >= FIRST_ERROR_STATUS) return `The site refused the answer (status ${status}).`;
  const cookies = [...new Set(ex.cookiesSet.map((c) => c.name))];
  const set = cookies.length ? ` and set these cookies: ${cookies.join(', ')}` : '';
  const next = ex.redirectTo ? ` Then it sent you to ${where(ex.redirectTo)}.` : '';
  return `The site accepted the answer (status ${status})${set}.${next}`;
}

function resultStage(ex: Exchange, view: PasskeyView): SignInStage {
  const label = view.ceremony === 'register' ? PASSKEY_STAGE.save : PASSKEY_STAGE.signIn;
  return stage(label, resultText(ex), [ex]);
}

function title(view: PasskeyView): string {
  if (!view.answer) return 'Passkey (WebAuthn): options sent, no answer seen';
  return view.ceremony === 'register'
    ? 'Passkey (WebAuthn): a new passkey was created'
    : 'Passkey (WebAuthn): sign-in with a passkey';
}

/**
 * Describes a passkey ceremony from the network alone. The browser's call to the device is not
 * on the network, so its stage links to no step.
 */
export function passkeyFlow(draft: Draft): SignInFlow {
  const view = passkeyView(draft);
  const ex = view.answerEx;
  const stages = [optionsStage(view), deviceStage(view)];
  if (ex) stages.push(answerStage(ex, view), resultStage(ex, view));
  return {
    protocol: 'passkey',
    title: title(view),
    appHost: view.appHost,
    providerHost: view.providerHost,
    stages,
    facts: passkeyFacts(view),
    notes: passkeyNotes(view),
  };
}
