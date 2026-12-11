import type { Exchange } from '../model';
import type { Draft } from './drafts';
import { yesNo } from './labels';
import { isWebAddress, responseTypes, where } from './params';
import { answerContent, callbacks } from './stages';
import type { SignInFact, SignInProtocol } from './types';

type Facts = SignInFact[];

function add(facts: Facts, label: string, value: string | null | undefined): void {
  if (value) facts.push({ label, value });
}

function askFacts(facts: Facts, ask: URLSearchParams, protocol: SignInProtocol): void {
  add(facts, 'Client id', ask.get('client_id'));
  add(facts, 'Scope', ask.get('scope'));
  add(facts, 'Response type', ask.get('response_type'));
  add(facts, 'Response mode', ask.get('response_mode'));
  const redirect = ask.get('redirect_uri');
  add(facts, 'Redirect address', isWebAddress(redirect) ? where(redirect) : redirect);
  if (responseTypes(ask).includes('code')) {
    const method = ask.get('code_challenge_method') ?? 'plain';
    add(facts, 'PKCE', ask.has('code_challenge') ? `yes (${method})` : 'no');
  }
  add(facts, 'State present', yesNo(ask.has('state')));
  if (protocol === 'oidc') add(facts, 'Nonce present', yesNo(ask.has('nonce')));
  add(facts, 'Prompt', ask.get('prompt'));
}

/** How the app proved who it is to the token address, without the secret itself. */
function clientAuth(ex: Exchange, body: URLSearchParams): string {
  const header = Object.entries(ex.requestHeaders).find(
    ([k]) => k.toLowerCase() === 'authorization',
  );
  if (header && /^basic\s/i.test(header[1])) return 'client secret in a Basic header';
  if (body.has('client_secret')) return 'client secret in the body';
  if (body.has('client_assertion')) return 'signed client assertion';
  return 'none (public client)';
}

function tokenFacts(facts: Facts, draft: Draft): void {
  const first = draft.tokens[0];
  if (!first) return;
  add(facts, 'Token endpoint', where(first.ex.url));
  const grants = [...new Set(draft.tokens.map((s) => s.params.get('grant_type') ?? ''))];
  add(facts, 'Grant type', grants.filter(Boolean).join(', '));
  add(facts, 'Client authentication', clientAuth(first.ex, first.params));
  const swap = draft.tokens.find((s) => s.params.get('grant_type') === 'authorization_code');
  if (swap) add(facts, 'PKCE verifier sent', yesNo(swap.params.has('code_verifier')));
}

export function oauthFacts(draft: Draft, protocol: SignInProtocol): SignInFact[] {
  const facts: Facts = [];
  const ask = draft.requests[0]?.params;
  if (ask) askFacts(facts, ask, protocol);
  const answer = callbacks(draft)[0];
  if (answer) {
    add(facts, 'Answer carries', answerContent(answer.params));
    if (!ask) add(facts, 'State present', yesNo(answer.params.has('state')));
  }
  tokenFacts(facts, draft);
  return facts;
}
