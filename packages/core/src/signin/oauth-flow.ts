import type { Draft } from './drafts';
import { STAGE } from './labels';
import { oauthFacts } from './oauth-facts';
import { oauthNotes } from './oauth-notes';
import { isBackgroundCall, responseTypes, where } from './params';
import type { Signal } from './signals';
import { callbacks, oauthAnswerStage, repeatText, roundCount, signInStage, stage } from './stages';
import type { SignInFlow, SignInProtocol, SignInStage } from './types';

function isOidc(draft: Draft): boolean {
  return (
    draft.requests.some(
      (s) =>
        (s.params.get('scope') ?? '').split(/\s+/).includes('openid') ||
        responseTypes(s.params).includes('id_token'),
    ) || draft.answers.some((s) => s.params.has('id_token'))
  );
}

function flowName(ask: URLSearchParams): string {
  const types = responseTypes(ask);
  const code = types.includes('code');
  const tokens = types.some((t) => t === 'token' || t === 'id_token');
  if (code && tokens) return 'hybrid flow (code and tokens at once)';
  if (tokens) return 'implicit flow (tokens come straight back)';
  if (code && ask.has('code_challenge')) return 'authorization code flow with PKCE';
  if (code) return 'authorization code flow';
  return `response type "${types.join(' ')}"`;
}

function title(draft: Draft, protocol: SignInProtocol): string {
  const prefix = protocol === 'oidc' ? 'OpenID Connect' : 'OAuth 2.0';
  const ask = draft.requests[0]?.params;
  if (ask) return `${prefix}: ${flowName(ask)}`;
  const answer = callbacks(draft)[0];
  if (answer) {
    const how = answer.carrier === 'form' ? 'in a form post' : 'in the address';
    return `${prefix}: tokens sent back ${how} (likely implicit flow)`;
  }
  return `${prefix}: token request (grant type ${draft.tokens[0]?.params.get('grant_type') ?? 'unknown'})`;
}

function askStage(draft: Draft): SignInStage | null {
  const first = draft.requests[0];
  if (!first) return null;
  const app = draft.appHost ? `The app at ${draft.appHost}` : 'The app';
  const scope = first.params.get('scope');
  const asked = `It asked for "${first.params.get('response_type') ?? ''}"${scope ? ` with scope "${scope}"` : ''}.`;
  return stage(
    STAGE.ask,
    `${app} sent you to ${where(first.ex.url)}. ${asked}${repeatText(roundCount(draft))}`,
    draft.requests.map((s) => s.ex),
  );
}

const GRANT_STAGE: Record<string, { label: string; what: string }> = {
  authorization_code: { label: STAGE.swap, what: 'the one-time code' },
  refresh_token: { label: STAGE.renew, what: 'its refresh token' },
};

function tokenStages(tokens: Signal[]): SignInStage[] {
  const byLabel = new Map<string, Signal[]>();
  for (const s of tokens) {
    const label = GRANT_STAGE[s.params.get('grant_type') ?? '']?.label ?? STAGE.tokens;
    byLabel.set(label, [...(byLabel.get(label) ?? []), s]);
  }
  return [...byLabel.values()].map((group) => {
    const first = group[0]!;
    const grant = first.params.get('grant_type') ?? '';
    const step = GRANT_STAGE[grant] ?? { label: STAGE.tokens, what: 'a token request' };
    const who = isBackgroundCall(first.ex) ? 'The page' : 'The app';
    return stage(
      step.label,
      `${who} sent ${step.what} to ${where(first.ex.url)} (grant type "${grant}") to get tokens.${repeatText(group.length)}`,
      group.map((s) => s.ex),
    );
  });
}

/** Describes an OAuth 2.0 or OpenID Connect sign-in. */
export function oauthFlow(draft: Draft): SignInFlow {
  const protocol: SignInProtocol = isOidc(draft) ? 'oidc' : 'oauth2';
  const stages = [askStage(draft), signInStage(draft), oauthAnswerStage(draft)].filter(
    (s): s is SignInStage => s !== null,
  );
  return {
    protocol,
    title: title(draft, protocol),
    appHost: draft.appHost,
    providerHost: draft.providerHost,
    stages: [...stages, ...tokenStages(draft.tokens)],
    facts: oauthFacts(draft, protocol),
    notes: oauthNotes(draft, protocol),
  };
}
