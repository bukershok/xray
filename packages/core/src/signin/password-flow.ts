import type { Exchange } from '../model';
import { hostOf } from '../sites';
import type { Draft } from './drafts';
import { LOCAL_HOSTS, yesNo } from './labels';
import { where } from './params';
import { answerContent, callbacks, oauthAnswerStage, signInStage } from './stages';
import type { SignInFact, SignInFlow, SignInNote, SignInStage } from './types';

function posts(draft: Draft): Exchange[] {
  return draft.passwords;
}

function facts(draft: Draft): SignInFact[] {
  const out: SignInFact[] = [];
  const first = posts(draft)[0];
  if (first) {
    out.push({ label: 'Login address', value: where(first.url) });
    out.push({ label: 'Password sent', value: String(posts(draft).length) });
    out.push({ label: 'Uses https', value: yesNo(first.url.startsWith('https:')) });
  }
  const answer = callbacks(draft)[0];
  if (answer) {
    out.push({ label: 'Answer carries', value: answerContent(answer.params) });
    out.push({ label: 'Answer sent to', value: where(answer.ex.url) });
  }
  return out;
}

function encryptionNote(draft: Draft): SignInNote | null {
  const first = posts(draft)[0];
  if (!first) return null;
  if (first.url.startsWith('https:')) {
    return {
      tone: 'good',
      text: 'Your password was sent over https, so it was encrypted on the way.',
    };
  }
  if (LOCAL_HOSTS.test(hostOf(first.url))) return null;
  return {
    tone: 'bad',
    text: `Your password was sent to ${hostOf(first.url)} over http, without encryption. Use https.`,
  };
}

function cookieNote(draft: Draft): SignInNote | null {
  const names = [...new Set(posts(draft).flatMap((ex) => ex.cookiesSet.map((c) => c.name)))];
  if (!names.length) return null;
  return {
    tone: 'neutral',
    text: `After the password was sent, the site set these cookies: ${names.join(', ')}.`,
  };
}

const CUSTOM_HANDOFF_NOTE: SignInNote = {
  tone: 'neutral',
  text: 'No standard OAuth request was seen (no client_id or response_type). The code hand-off back to the app is likely custom to this site.',
};

/**
 * Describes a password form on a site. When the login site then sends a one-time code back to
 * the app, it is likely an OAuth-style hand-off without the standard request.
 */
export function passwordFlow(draft: Draft): SignInFlow {
  const host = draft.providerHost ?? '';
  const handoff = callbacks(draft).length > 0;
  const stages = [signInStage(draft), handoff ? oauthAnswerStage(draft) : null].filter(
    (s): s is SignInStage => s !== null,
  );
  const notes = [encryptionNote(draft), cookieNote(draft), handoff ? CUSTOM_HANDOFF_NOTE : null];
  return {
    protocol: handoff ? 'oauth2' : 'password',
    title: handoff
      ? `Likely OAuth 2.0 style: password form on ${host}, then a one-time code back to the app`
      : `Password form on ${host}`,
    // With no hand-off, the form is on the app's own site.
    appHost: draft.appHost ?? (handoff ? undefined : draft.providerHost),
    providerHost: draft.providerHost,
    stages,
    facts: facts(draft),
    notes: notes.filter((n): n is SignInNote => n !== null),
  };
}
