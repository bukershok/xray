import type { Exchange } from '../model';
import { hostOf, searchParamsOf } from '../sites';
import type { Draft } from './drafts';
import { STAGE, times } from './labels';
import { where } from './params';
import type { AnswerCarrier, Signal } from './signals';
import type { SignInStage } from './types';

export function stage(label: string, explanation: string, exchanges: Exchange[]): SignInStage {
  return { label, explanation, exchangeIds: exchanges.map((ex) => ex.id) };
}

/** "This happened 3 times." when a step repeats; empty otherwise. */
export function repeatText(count: number): string {
  return count > 1 ? ` This happened ${times(count)}.` : '';
}

/** A password try likely failed when the site answered with an error or sent you back with one. */
function looksFailed(ex: Exchange): boolean {
  if ((ex.response?.status ?? 0) >= 400) return true;
  return !!ex.redirectTo && searchParamsOf(ex.redirectTo).has('error');
}

/**
 * How many times the flow ran. A request only starts a new round after an answer, so a provider
 * page that repeats the request's parameters in its own address is not counted twice.
 */
export function roundCount(draft: Draft): number {
  const events = [
    ...draft.requests.map((s) => ({ at: s.ex.startedAt, ask: true })),
    ...draft.answers.map((s) => ({ at: s.ex.startedAt, ask: false })),
  ].sort((a, b) => a.at - b.at);
  let rounds = 0;
  let waiting = false;
  for (const e of events) {
    if (e.ask && !waiting) rounds++;
    waiting = e.ask;
  }
  return Math.max(rounds, draft.answers.length);
}

export function signInStage(draft: Draft): SignInStage | null {
  if (!draft.signIns.length) return null;
  const host = draft.providerHost ?? hostOf(draft.signIns[0]!.url);
  const posts = draft.passwords;
  if (!posts.length) {
    return stage(
      STAGE.signIn,
      `You were on ${host}. Xray saw no password field sent there: you were likely signed in already, or used another way such as a passkey or a code.`,
      draft.signIns,
    );
  }
  const failed = posts.filter(looksFailed).length;
  const failedText = failed
    ? ` ${failed} of these likely failed: the site answered with an error.`
    : '';
  return stage(
    STAGE.signIn,
    `You sent your sign-in details to ${where(posts[0]!.url)} ${times(posts.length)}.${failedText}`,
    draft.signIns,
  );
}

const CARRIER_TEXT: Record<AnswerCarrier, string> = {
  query: 'in the address',
  fragment: 'after "#" in the address',
  form: 'in a form post',
};

const TOKEN_NAMES: Record<string, string> = {
  access_token: 'an access token',
  id_token: 'an ID token',
};

/** What an OAuth answer carried, without its value. */
export function answerContent(params: URLSearchParams): string {
  const error = params.get('error');
  if (error) return `an error ("${error}")`;
  const tokens = Object.entries(TOKEN_NAMES).filter(([p]) => params.has(p));
  if (tokens.length) return tokens.map(([, name]) => name).join(' and ');
  return 'a one-time code';
}

export function oauthAnswerStage(draft: Draft): SignInStage | null {
  const first = draft.answers[0];
  if (first?.kind !== 'callback') return null;
  const provider = draft.providerHost ?? 'The login provider';
  return stage(
    STAGE.answer,
    `${provider} sent you back to ${where(first.ex.url)} with ${answerContent(first.params)} ${CARRIER_TEXT[first.carrier]}.${repeatText(draft.answers.length)}`,
    draft.answers.map((s) => s.ex),
  );
}

export function callbacks(draft: Draft): Array<Extract<Signal, { kind: 'callback' }>> {
  return draft.answers.filter((s) => s.kind === 'callback');
}
