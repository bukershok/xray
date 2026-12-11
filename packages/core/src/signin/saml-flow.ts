import type { Draft } from './drafts';
import { SAML_SUCCESS, STAGE, shortStatus } from './labels';
import { where } from './params';
import { samlFacts } from './saml-facts';
import { samlNotes } from './saml-notes';
import { samlRequests, samlResponses, type SamlBinding } from './signals';
import { repeatText, roundCount, signInStage, stage } from './stages';
import type { SignInFlow, SignInStage } from './types';

const BINDING_TEXT: Record<SamlBinding, string> = { redirect: 'redirect', POST: 'form post' };

function title(draft: Draft): string {
  const request = samlRequests(draft.requests)[0];
  const response = samlResponses(draft.answers)[0];
  if (!response) return 'SAML 2.0: request sent, no answer seen';
  const back = `${response.binding === 'POST' ? 'POST' : 'redirect'} back to the app`;
  if (!request) return `SAML 2.0: started at the login provider (IdP-initiated), then ${back}`;
  return `SAML 2.0: ${BINDING_TEXT[request.binding]}, then ${back}`;
}

function askStage(draft: Draft): SignInStage | null {
  const first = samlRequests(draft.requests)[0];
  if (!first) return null;
  const app = draft.appHost ? `The app at ${draft.appHost}` : 'The app';
  return stage(
    STAGE.ask,
    `${app} sent a SAML login request to ${where(first.ex.url)} by ${BINDING_TEXT[first.binding]}.${repeatText(roundCount(draft))}`,
    draft.requests.map((s) => s.ex),
  );
}

function statusText(code: string | undefined): string {
  if (!code) return '';
  return code === SAML_SUCCESS
    ? ' It says the sign-in worked.'
    : ` It reports "${shortStatus(code)}".`;
}

function answerStage(draft: Draft): SignInStage | null {
  const first = samlResponses(draft.answers)[0];
  if (!first) return null;
  const provider = draft.providerHost ?? 'The login provider';
  return stage(
    STAGE.answer,
    `${provider} sent the SAML response to ${where(first.ex.url)} by ${BINDING_TEXT[first.binding]}.${statusText(first.facts?.statusCode)}${repeatText(draft.answers.length)}`,
    draft.answers.map((s) => s.ex),
  );
}

/** Describes a SAML 2.0 sign-in. */
export function samlFlow(draft: Draft): SignInFlow {
  const stages = [askStage(draft), signInStage(draft), answerStage(draft)].filter(
    (s): s is SignInStage => s !== null,
  );
  return {
    protocol: 'saml',
    title: title(draft),
    appHost: draft.appHost,
    providerHost: draft.providerHost,
    stages,
    facts: samlFacts(draft),
    notes: samlNotes(draft),
  };
}
