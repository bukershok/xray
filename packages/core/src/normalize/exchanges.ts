import type { Exchange, RawEvent, RawSession, SetCookie } from '../model';
import { parseSetCookie } from '../decode';
import { connectionOf } from './connection';
import { extensionOf, isExtensionFile } from './extension-source';
import {
  loadingFailed,
  requestExtraInfo,
  requestWillBeSent,
  responseExtraInfo,
  responseReceived,
  type CdpResponse,
  type RequestExtraInfo,
  type ResponseExtraInfo,
} from './cdp-events';

function lowerKeys(h: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));
}

function setCookieLines(h: Record<string, string>): string[] {
  const raw = lowerKeys(h)['set-cookie'];
  return raw ? raw.split('\n').filter(Boolean) : [];
}

function cookiesFromResponse(extra: ResponseExtraInfo | undefined): SetCookie[] {
  if (!extra) return [];
  const blocked = new Map(extra.blockedCookies.map((b) => [b.cookieLine, b.blockedReasons]));
  const cookies: SetCookie[] = [];
  for (const line of setCookieLines(extra.headers)) {
    const parsed = parseSetCookie(line);
    if (parsed) cookies.push({ ...parsed, blockedReasons: blocked.get(line) ?? [] });
  }
  return cookies;
}

function applyRequestExtra(ex: Exchange, extra: RequestExtraInfo | undefined): void {
  if (!extra) return;
  ex.cookiesSent = extra.associatedCookies.map(({ cookie, blockedReasons }) => ({
    ...cookie,
    blockedReasons,
  }));
  // The extra-info headers are what went on the wire, including Cookie.
  ex.requestHeaders = { ...ex.requestHeaders, ...lowerKeys(extra.headers) };
}

function applyResponseExtra(ex: Exchange, extra: ResponseExtraInfo | undefined): void {
  if (!extra || !ex.response) return;
  ex.response.headers = { ...ex.response.headers, ...lowerKeys(extra.headers) };
  ex.cookiesSet = cookiesFromResponse(extra);
}

/** An extra-info event with the session that reported it. */
interface Extra<T> {
  session: string | undefined;
  info: T;
}

/** Events gathered so far, grouped by request id. */
interface Collected {
  exchanges: Exchange[];
  hopsById: Map<string, Exchange[]>;
  reqExtra: Map<string, Array<Extra<RequestExtraInfo>>>;
  resExtra: Map<string, Array<Extra<ResponseExtraInfo>>>;
  /** The session that first reported each request id. */
  owner: Map<string, string | undefined>;
  sessions: Record<string, RawSession>;
}

function pushTo<T>(map: Map<string, T[]>, id: string, item: T): void {
  const list = map.get(id);
  if (list) list.push(item);
  else map.set(id, [item]);
}

function setResponse(ex: Exchange, r: CdpResponse): void {
  ex.response = {
    status: r.status,
    statusText: r.statusText,
    headers: lowerKeys(r.headers),
    mimeType: r.mimeType,
  };
  ex.connection = connectionOf(r);
}

function onRequestWillBeSent(c: Collected, event: RawEvent): void {
  const p = requestWillBeSent.safeParse(event.params);
  if (!p.success || isExtensionFile(p.data.request.url)) return;
  const e = p.data;
  const hops = c.hopsById.get(e.requestId) ?? [];
  // Request ids are unique in one browser, and a request can be reported by two sessions (a
  // worker seen from its page and from the browser). The second report is the same request,
  // not a redirect.
  if (hops.length && !e.redirectResponse && c.owner.get(e.requestId) !== event.session) return;
  if (!hops.length) c.owner.set(e.requestId, event.session);
  const previous = hops.at(-1);
  if (previous && e.redirectResponse) {
    setResponse(previous, e.redirectResponse);
    previous.redirectTo = e.request.url;
  }
  const ex: Exchange = {
    id: `${e.requestId}:${hops.length}`,
    requestId: e.requestId,
    hop: hops.length,
    url: e.request.url,
    method: e.request.method,
    resourceType: e.type,
    initiatorType: e.initiator.type,
    initiatorUrl: e.initiator.url,
    startedAt: Math.round(e.wallTime * 1000),
    requestHeaders: lowerKeys(e.request.headers),
    postData: e.request.postData,
    cookiesSent: [],
    cookiesSet: [],
  };
  const extension = extensionOf(e, event.session ? c.sessions[event.session] : undefined);
  if (extension) ex.extension = extension;
  hops.push(ex);
  c.hopsById.set(e.requestId, hops);
  c.exchanges.push(ex);
}

function onResponseReceived(c: Collected, params: unknown): void {
  const p = responseReceived.safeParse(params);
  const last = p.success ? c.hopsById.get(p.data.requestId)?.at(-1) : undefined;
  if (p.success && last) setResponse(last, p.data.response);
}

function onLoadingFailed(c: Collected, params: unknown): void {
  const p = loadingFailed.safeParse(params);
  const last = p.success ? c.hopsById.get(p.data.requestId)?.at(-1) : undefined;
  if (p.success && last) {
    last.failure = {
      errorText: p.data.errorText,
      corsError: p.data.corsErrorStatus?.corsError,
      blockedReason: p.data.blockedReason,
      canceled: p.data.canceled,
    };
  }
}

function collect(c: Collected, event: RawEvent): void {
  switch (event.method) {
    case 'Network.requestWillBeSent':
      return onRequestWillBeSent(c, event);
    case 'Network.requestWillBeSentExtraInfo': {
      const p = requestExtraInfo.safeParse(event.params);
      if (p.success) pushTo(c.reqExtra, p.data.requestId, { session: event.session, info: p.data });
      return;
    }
    case 'Network.responseReceivedExtraInfo': {
      const p = responseExtraInfo.safeParse(event.params);
      if (p.success) pushTo(c.resExtra, p.data.requestId, { session: event.session, info: p.data });
      return;
    }
    case 'Network.responseReceived':
      return onResponseReceived(c, event.params);
    case 'Network.loadingFailed':
      return onLoadingFailed(c, event.params);
  }
}

/**
 * The extras of one request, from one session only. Two sessions can report the same request,
 * and extras are matched to hops by position, so a second copy would shift every cookie by a hop.
 * Extras can arrive before the request itself, so the choice is made at the end.
 */
function fromOwner<T>(extras: Array<Extra<T>> | undefined, owner: string | undefined): T[] {
  if (!extras?.length) return [];
  const session = extras.some((e) => e.session === owner) ? owner : extras[0]?.session;
  return extras.filter((e) => e.session === session).map((e) => e.info);
}

function applyExtras(c: Collected): void {
  for (const [id, hops] of c.hopsById) {
    const owner = c.owner.get(id);
    const requests = fromOwner(c.reqExtra.get(id), owner);
    const responses = fromOwner(c.resExtra.get(id), owner);
    hops.forEach((hop, i) => {
      applyRequestExtra(hop, requests[i]);
      // Match responses in order, skipping any whose status does not fit this hop.
      while (responses.length && hop.response && responses[0]?.statusCode !== hop.response.status) {
        responses.shift();
      }
      if (hop.response) applyResponseExtra(hop, responses.shift());
    });
  }
}

/**
 * Turns raw CDP network events into one Exchange per request hop.
 * A redirect chain shares one request id, so each hop becomes its own Exchange.
 * Extra-info events carry cookies and arrive in hop order, so they are matched by position.
 * Events may come from several sessions (tabs, frames, an extension's background): `sessions`
 * says which of them belong to an extension.
 */
export function buildExchanges(
  events: RawEvent[],
  sessions: Record<string, RawSession> = {},
): Exchange[] {
  const c: Collected = {
    exchanges: [],
    hopsById: new Map(),
    reqExtra: new Map(),
    resExtra: new Map(),
    owner: new Map(),
    sessions,
  };
  for (const event of events) collect(c, event);
  applyExtras(c);
  return c.exchanges.sort((a, b) => a.startedAt - b.startedAt);
}
