import { hostOf } from '../sites';
import type { Draft } from './drafts';
import { LOCAL_HOSTS } from './labels';
import { isBackgroundCall, isWebAddress, responseTypes } from './params';
import { callbacks } from './stages';
import type { SignInNote, SignInProtocol } from './types';

type Note = SignInNote | null;

function implicitNote(ask: URLSearchParams): Note {
  const types = responseTypes(ask);
  if (!types.some((t) => t === 'token' || t === 'id_token')) return null;
  return {
    tone: types.includes('code') ? 'warn' : 'bad',
    text: 'Tokens come straight back to the browser (implicit or hybrid flow). This is no longer recommended. Use the authorization code flow with PKCE.',
  };
}

function pkceNote(ask: URLSearchParams): Note {
  if (!responseTypes(ask).includes('code')) return null;
  if (!ask.has('code_challenge')) {
    return {
      tone: 'warn',
      text: 'No PKCE. A stolen code could likely be swapped for tokens. Add PKCE: a code_challenge with the S256 method.',
    };
  }
  return ask.get('code_challenge_method') === 'S256'
    ? {
        tone: 'good',
        text: 'PKCE with S256 protects the code: only this app can swap it for tokens.',
      }
    : { tone: 'warn', text: 'PKCE uses the "plain" method, which protects less. Use S256.' };
}

function stateNote(ask: URLSearchParams): Note {
  return ask.has('state')
    ? {
        tone: 'good',
        text: 'A state value was sent. It ties the answer to this browser, so a forged answer is refused.',
      }
    : {
        tone: 'warn',
        text: 'No state value was sent. A forged answer could likely be slipped in (cross-site request forgery). Send a random state and check it on return.',
      };
}

function nonceNote(ask: URLSearchParams, protocol: SignInProtocol): Note {
  if (protocol !== 'oidc') return null;
  if (ask.has('nonce')) {
    return {
      tone: 'good',
      text: 'A nonce was sent. It stops an old ID token from being used again.',
    };
  }
  const tokensInBrowser = responseTypes(ask).includes('id_token');
  return tokensInBrowser
    ? {
        tone: 'bad',
        text: 'No nonce was sent, but the ID token comes straight back. An old ID token could be replayed. Send a nonce.',
      }
    : null;
}

function redirectNote(ask: URLSearchParams): Note {
  const redirect = ask.get('redirect_uri');
  if (!isWebAddress(redirect) || !redirect.startsWith('http:')) return null;
  if (LOCAL_HOSTS.test(hostOf(redirect))) return null;
  return {
    tone: 'warn',
    text: `The redirect address uses http, not https. The answer travels to ${hostOf(redirect)} without encryption.`,
  };
}

function answerNotes(draft: Draft): SignInNote[] {
  const notes: SignInNote[] = [];
  for (const s of callbacks(draft)) {
    const error = s.params.get('error');
    if (error)
      notes.push({
        tone: 'bad',
        text: `The login provider answered with an error: "${error}". Sign-in did not finish.`,
      });
    const tokens = s.params.has('access_token') || s.params.has('id_token');
    if (tokens && s.carrier === 'query') {
      notes.push({
        tone: 'bad',
        text: `Tokens were sent to ${hostOf(s.ex.url)} in the address. Addresses end up in server logs and browser history. Send a code instead.`,
      });
    }
    if (tokens && s.carrier === 'fragment') {
      notes.push({
        tone: 'warn',
        text: 'Tokens came back after "#" in the address. They stay in browser history, and any script on the page can read them.',
      });
    }
  }
  return notes;
}

function tokenNotes(draft: Draft): SignInNote[] {
  const notes: SignInNote[] = [];
  for (const s of draft.tokens) {
    if (isBackgroundCall(s.ex) && s.params.has('client_secret')) {
      notes.push({
        tone: 'bad',
        text: 'The page sent a client secret from the browser, where anyone can read it. Keep secrets on the server, or use PKCE without a secret.',
      });
    }
    if (s.params.get('grant_type') === 'password') {
      notes.push({
        tone: 'bad',
        text: 'The app sent your password straight to the token address (password grant). This grant is deprecated. Use the authorization code flow.',
      });
    }
  }
  return notes;
}

function missingSwapNote(draft: Draft): Note {
  const ask = draft.requests[0]?.params;
  if (!ask || !responseTypes(ask).includes('code') || draft.tokens.length) return null;
  if (!callbacks(draft).some((s) => s.params.has('code'))) return null;
  return {
    tone: 'neutral',
    text: 'The swap of the code for tokens was not seen. The app’s server likely did it, which is normal for apps with a server.',
  };
}

/** Removes repeats: a flow that ran several times gives the same note each round. */
function unique(notes: Note[]): SignInNote[] {
  const seen = new Map<string, SignInNote>();
  for (const n of notes) if (n && !seen.has(n.text)) seen.set(n.text, n);
  return [...seen.values()];
}

export function oauthNotes(draft: Draft, protocol: SignInProtocol): SignInNote[] {
  const ask = draft.requests[0]?.params;
  const askNotes = ask
    ? [
        implicitNote(ask),
        pkceNote(ask),
        stateNote(ask),
        nonceNote(ask, protocol),
        redirectNote(ask),
      ]
    : [];
  return unique([...askNotes, ...answerNotes(draft), ...tokenNotes(draft), missingSwapNote(draft)]);
}
