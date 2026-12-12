import {
  decodeSamlRequest,
  decodeSamlResponse,
  type SamlRequestFacts,
  type SamlResponseFacts,
} from '../decode';
import type { Exchange, Recording } from '../model';
import { searchParamsOf } from '../sites';
import { ANSWER_PARAMS } from './labels';
import { bodyParams, fragmentParams, hasPasswordField } from './params';
import {
  passkeySignal,
  type PasskeyAnswerSignal,
  type PasskeyOptionsSignal,
} from './passkey-signals';

export type SamlBinding = 'redirect' | 'POST';
export type AnswerCarrier = 'query' | 'fragment' | 'form';

/** One exchange that plays a known part in a sign-in. */
export type Signal =
  | { kind: 'authorize'; ex: Exchange; params: URLSearchParams }
  | { kind: 'password'; ex: Exchange; params: URLSearchParams }
  | { kind: 'token'; ex: Exchange; params: URLSearchParams }
  | {
      kind: 'callback';
      ex: Exchange;
      params: URLSearchParams;
      carrier: AnswerCarrier;
      /** The exchange that redirected the browser here, if any. */
      from?: Exchange;
    }
  | {
      kind: 'saml-request';
      ex: Exchange;
      params: URLSearchParams;
      binding: SamlBinding;
      facts: SamlRequestFacts | null;
    }
  | {
      kind: 'saml-response';
      ex: Exchange;
      params: URLSearchParams;
      binding: SamlBinding;
      facts: SamlResponseFacts | null;
    }
  | PasskeyOptionsSignal
  | PasskeyAnswerSignal;

export type SamlRequestSignal = Extract<Signal, { kind: 'saml-request' }>;
export type SamlResponseSignal = Extract<Signal, { kind: 'saml-response' }>;

export function samlRequests(signals: Signal[]): SamlRequestSignal[] {
  return signals.filter((s): s is SamlRequestSignal => s.kind === 'saml-request');
}

export function samlResponses(signals: Signal[]): SamlResponseSignal[] {
  return signals.filter((s): s is SamlResponseSignal => s.kind === 'saml-response');
}

function carriesAnswer(params: URLSearchParams): boolean {
  return ANSWER_PARAMS.some((p) => params.has(p)) || (params.has('error') && params.has('state'));
}

function isAuthorize(params: URLSearchParams | null): params is URLSearchParams {
  return !!params && params.has('client_id') && params.has('response_type');
}

function samlSignal(ex: Exchange, body: URLSearchParams | null): Signal | null {
  const query = searchParamsOf(ex.url);
  const response = body?.get('SAMLResponse') ?? query.get('SAMLResponse');
  if (response) {
    const params = body?.has('SAMLResponse') ? body : query;
    const binding = params === body ? 'POST' : 'redirect';
    return { kind: 'saml-response', ex, params, binding, facts: decodeSamlResponse(response) };
  }
  const request = body?.get('SAMLRequest') ?? query.get('SAMLRequest');
  if (!request) return null;
  const params = body?.has('SAMLRequest') ? body : query;
  const binding = params === body ? 'POST' : 'redirect';
  return { kind: 'saml-request', ex, params, binding, facts: decodeSamlRequest(request) };
}

/** Sorts one exchange. The order matters: a login form that carries a SAML request is a sign-in. */
function classify(ex: Exchange): Signal | null {
  const passkey = passkeySignal(ex);
  if (passkey) return passkey;
  const body = ex.method === 'POST' ? bodyParams(ex) : null;
  if (body?.has('SAMLResponse')) return samlSignal(ex, body);
  // The password grant carries a password too, but it is a token request.
  if (body?.has('grant_type')) return { kind: 'token', ex, params: body };
  if (body && hasPasswordField(body)) return { kind: 'password', ex, params: body };
  const saml = samlSignal(ex, body);
  if (saml) return saml;
  const query = searchParamsOf(ex.url);
  if (isAuthorize(query)) return { kind: 'authorize', ex, params: query };
  if (isAuthorize(body)) return { kind: 'authorize', ex, params: body };
  if (ex.resourceType !== 'Document') return null;
  if (body && carriesAnswer(body)) return { kind: 'callback', ex, params: body, carrier: 'form' };
  if (carriesAnswer(query)) return { kind: 'callback', ex, params: query, carrier: 'query' };
  return null;
}

/** Tokens after "#" in a redirect: the browser lands on the next hop without sending them. */
function fragmentCallback(ex: Exchange, next: Exchange | undefined): Signal | null {
  // redirectTo is the next request's address, which never has a "#" part; Location keeps it.
  const params = fragmentParams(ex.response?.headers['location']);
  if (!carriesAnswer(params)) return null;
  return { kind: 'callback', ex: next ?? ex, params, carrier: 'fragment', from: ex };
}

/** Finds every exchange that plays a part in a sign-in, in the order they happened. */
export function scanSignals(recording: Recording): Signal[] {
  const byHop = new Map(recording.exchanges.map((ex) => [`${ex.requestId} ${ex.hop}`, ex]));
  const signals: Signal[] = [];
  for (const ex of recording.exchanges) {
    const signal = classify(ex);
    if (signal?.kind === 'callback') signal.from = byHop.get(`${ex.requestId} ${ex.hop - 1}`);
    if (signal) signals.push(signal);
    const next = byHop.get(`${ex.requestId} ${ex.hop + 1}`);
    const viaFragment = fragmentCallback(ex, next);
    if (viaFragment) signals.push(viaFragment);
  }
  return signals;
}
