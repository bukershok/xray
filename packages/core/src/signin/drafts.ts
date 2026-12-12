import type { Exchange } from '../model';
import { hostOf } from '../sites';
import { isWebAddress, originPath } from './params';
import type { Signal } from './signals';

export type Family = 'oauth' | 'saml' | 'password' | 'passkey';

/** A sign-in being put together from its signals, before it is described. */
export interface Draft {
  family: Family;
  key: string;
  providerHost?: string;
  appHost?: string;
  clientId?: string;
  /** Origin and path where the answer must arrive: the redirect address or the ACS address. */
  returnTo?: string;
  requests: Signal[];
  /** Password posts and the provider's own pages. */
  signIns: Exchange[];
  /** Only the posts that carried a password. */
  passwords: Exchange[];
  answers: Signal[];
  tokens: Signal[];
  /** Positions in recording.exchanges of everything in this draft. */
  positions: number[];
}

type Init = Pick<Draft, 'family' | 'providerHost' | 'appHost' | 'clientId'>;

function findOrCreate(drafts: Draft[], key: string, init: Init): Draft {
  const found = drafts.find((d) => d.key === key);
  if (found) return found;
  const draft: Draft = {
    ...init,
    key,
    requests: [],
    signIns: [],
    passwords: [],
    answers: [],
    tokens: [],
    positions: [],
  };
  drafts.push(draft);
  return draft;
}

function latest(drafts: Draft[], test: (d: Draft) => boolean): Draft | undefined {
  return drafts.findLast(test);
}

function placeAuthorize(drafts: Draft[], s: Signal): Draft {
  const host = hostOf(s.ex.url);
  const clientId = s.params.get('client_id') ?? '';
  const draft = findOrCreate(drafts, `oauth ${host} ${clientId}`, {
    family: 'oauth',
    providerHost: host,
    clientId,
  });
  const redirect = s.params.get('redirect_uri');
  if (isWebAddress(redirect)) {
    draft.returnTo ??= originPath(redirect);
    draft.appHost ??= hostOf(redirect);
  }
  draft.requests.push(s);
  return draft;
}

function placeSamlRequest(drafts: Draft[], s: Extract<Signal, { kind: 'saml-request' }>): Draft {
  const host = hostOf(s.ex.url);
  const draft = findOrCreate(drafts, `saml ${host} ${s.facts?.issuer ?? ''}`, {
    family: 'saml',
    providerHost: host,
  });
  const acs = s.facts?.assertionConsumerServiceUrl;
  if (isWebAddress(acs)) {
    draft.returnTo ??= originPath(acs);
    draft.appHost ??= hostOf(acs);
  }
  draft.requests.push(s);
  return draft;
}

function placePassword(drafts: Draft[], s: Signal): Draft {
  const host = hostOf(s.ex.url);
  const draft =
    latest(drafts, (d) => d.providerHost === host) ??
    findOrCreate(drafts, `password ${host}`, { family: 'password', providerHost: host });
  draft.signIns.push(s.ex);
  draft.passwords.push(s.ex);
  return draft;
}

/**
 * A callback belongs to the flow whose redirect address it reaches, or to the flow whose provider
 * just redirected here. A bare "code=" with neither is not a sign-in (it may be a coupon code).
 */
function placeCallback(drafts: Draft[], s: Extract<Signal, { kind: 'callback' }>): Draft | null {
  const host = hostOf(s.ex.url);
  const target = originPath(s.ex.url);
  const fromHost = s.from ? hostOf(s.from.url) : undefined;
  let draft = latest(drafts, (d) => d.returnTo === target);
  if (!draft && fromHost && fromHost !== host) {
    draft = latest(drafts, (d) => d.providerHost === fromHost);
  }
  if (!draft && (s.params.has('access_token') || s.params.has('id_token'))) {
    const providerHost = fromHost !== host ? fromHost : undefined;
    draft = findOrCreate(drafts, `oauth answer ${host}`, { family: 'oauth', providerHost });
  }
  if (!draft) return null;
  draft.appHost ??= host;
  draft.answers.push(s);
  return draft;
}

function placeToken(drafts: Draft[], s: Signal): Draft {
  const host = hostOf(s.ex.url);
  const clientId = s.params.get('client_id');
  const isCodeSwap = s.params.get('grant_type') === 'authorization_code';
  const oauth = (d: Draft): boolean => d.family === 'oauth';
  const draft =
    (clientId ? latest(drafts, (d) => oauth(d) && d.clientId === clientId) : undefined) ??
    latest(drafts, (d) => oauth(d) && d.providerHost === host) ??
    (isCodeSwap ? latest(drafts, oauth) : undefined) ??
    findOrCreate(drafts, `oauth token ${host}`, { family: 'oauth', providerHost: host });
  draft.tokens.push(s);
  return draft;
}

function placeSamlResponse(drafts: Draft[], s: Extract<Signal, { kind: 'saml-response' }>): Draft {
  const target = originPath(s.ex.url);
  const saml = (d: Draft): boolean => d.family === 'saml';
  const draft =
    latest(drafts, (d) => saml(d) && d.returnTo === target) ??
    latest(drafts, saml) ??
    findOrCreate(drafts, `saml answer ${s.facts?.issuer ?? ''}`, {
      family: 'saml',
      providerHost: s.ex.initiatorUrl ? hostOf(s.ex.initiatorUrl) : undefined,
    });
  draft.appHost ??= hostOf(s.ex.url);
  draft.answers.push(s);
  return draft;
}

type PasskeySignal = Extract<Signal, { kind: 'passkey-options' | 'passkey-answer' }>;

function isPasskey(s: Signal): s is PasskeySignal {
  return s.kind === 'passkey-options' || s.kind === 'passkey-answer';
}

/** The ceremony a passkey step is for, when known: register or sign in. */
function ceremonyOf(s: PasskeySignal): string | undefined {
  return s.kind === 'passkey-answer' ? s.answer.ceremony : s.options.ceremony;
}

/**
 * A passkey step joins the latest passkey flow that has no answer yet and is not for the other
 * ceremony. Each answer ends a flow, so every try is explained on its own. Passkey flows have no
 * provider host here, so password posts and OAuth answers are never placed in them.
 */
function placePasskey(drafts: Draft[], s: PasskeySignal): Draft {
  const ceremony = ceremonyOf(s);
  const open = latest(drafts, (d) => {
    if (d.family !== 'passkey' || d.answers.length) return false;
    const asked = d.requests.filter(isPasskey).map(ceremonyOf).find(Boolean);
    return !asked || !ceremony || asked === ceremony;
  });
  const draft = open ?? findOrCreate(drafts, `passkey ${drafts.length}`, { family: 'passkey' });
  if (s.kind === 'passkey-answer') draft.answers.push(s);
  else draft.requests.push(s);
  return draft;
}

function place(drafts: Draft[], s: Signal): Draft | null {
  switch (s.kind) {
    case 'authorize':
      return placeAuthorize(drafts, s);
    case 'saml-request':
      return placeSamlRequest(drafts, s);
    case 'password':
      return placePassword(drafts, s);
    case 'callback':
      return placeCallback(drafts, s);
    case 'token':
      return placeToken(drafts, s);
    case 'saml-response':
      return placeSamlResponse(drafts, s);
    case 'passkey-options':
    case 'passkey-answer':
      return placePasskey(drafts, s);
  }
}

/** Puts the signals together into sign-in flows. Repeated rounds of one flow stay one draft. */
export function groupSignals(signals: Signal[], exchanges: Exchange[]): Draft[] {
  const position = new Map(exchanges.map((ex, i) => [ex.id, i]));
  const drafts: Draft[] = [];
  for (const s of signals) {
    place(drafts, s)?.positions.push(position.get(s.ex.id) ?? 0);
  }
  return drafts;
}
