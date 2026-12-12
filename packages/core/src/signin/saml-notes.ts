import { hostOf } from '../sites';
import { formatUtc } from '../time';
import type { Draft } from './drafts';
import { LOCAL_HOSTS, SAML_SUCCESS, shortStatus } from './labels';
import { isWebAddress, originPath, where } from './params';
import { samlRequests, samlResponses, type SamlResponseSignal } from './signals';
import type { SignInNote } from './types';

type Note = SignInNote | null;

function statusNote(s: SamlResponseSignal): Note {
  const code = s.facts?.statusCode;
  if (!code || code === SAML_SUCCESS) return null;
  return {
    tone: 'bad',
    text: `The login provider answered "${shortStatus(code)}": sign-in failed there. Check the provider’s log for this sign-in.`,
  };
}

function destinationNote(s: SamlResponseSignal): Note {
  const destination = s.facts?.destination;
  if (!destination || destination === originPath(s.ex.url)) return null;
  return {
    tone: 'bad',
    text: `The response is addressed to ${isWebAddress(destination) ? where(destination) : destination}, but it was posted to ${where(s.ex.url)}. The app will likely refuse it. Make the ACS address in the login provider match the app.`,
  };
}

function expiryNote(s: SamlResponseSignal): Note {
  const end = s.facts?.notOnOrAfter ? Date.parse(s.facts.notOnOrAfter) : NaN;
  if (Number.isNaN(end) || end > s.ex.startedAt) return null;
  return {
    tone: 'bad',
    text: `The SAML response expired (valid until ${formatUtc(end)}) before it reached the app. Check the clocks of both servers and the response lifetime.`,
  };
}

function signatureNote(s: SamlResponseSignal): Note {
  if (!s.facts) return null;
  return s.facts.hasSignature
    ? { tone: 'good', text: 'The SAML response is signed. (Xray did not check the signature.)' }
    : {
        tone: 'bad',
        text: 'The SAML response has no signature. Anyone could forge it. Turn on response or assertion signing.',
      };
}

function audienceNote(s: SamlResponseSignal, appIssuer: string | undefined): Note {
  const audience = s.facts?.audience;
  if (!audience || !appIssuer || audience === appIssuer) return null;
  return {
    tone: 'bad',
    text: `The response is meant for "${audience}", but the app calls itself "${appIssuer}". The app will likely refuse it.`,
  };
}

function plainHttpNote(s: SamlResponseSignal): Note {
  const host = hostOf(s.ex.url);
  if (!s.ex.url.startsWith('http:') || LOCAL_HOSTS.test(host)) return null;
  return {
    tone: 'warn',
    text: `The SAML response went to ${host} over http, without encryption. Use https.`,
  };
}

function idpInitiatedNote(draft: Draft): Note {
  if (samlRequests(draft.requests).length || !samlResponses(draft.answers).length) return null;
  return {
    tone: 'warn',
    text: 'No SAML request from the app was seen: the sign-in likely started at the login provider. The app cannot tie the answer to a request it made.',
  };
}

export function samlNotes(draft: Draft): SignInNote[] {
  const appIssuer = samlRequests(draft.requests)[0]?.facts?.issuer;
  const notes: Note[] = [idpInitiatedNote(draft)];
  for (const s of samlResponses(draft.answers)) {
    notes.push(
      statusNote(s),
      destinationNote(s),
      expiryNote(s),
      audienceNote(s, appIssuer),
      plainHttpNote(s),
      signatureNote(s),
    );
  }
  const seen = new Map<string, SignInNote>();
  for (const n of notes) if (n && !seen.has(n.text)) seen.set(n.text, n);
  return [...seen.values()];
}
