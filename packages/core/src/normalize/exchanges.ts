import type { Exchange, RawEvent, SetCookie } from '../model';
import { parseSetCookie } from '../decode';
import { connectionOf } from './connection';
import {
  loadingFailed,
  requestExtraInfo,
  requestWillBeSent,
  responseExtraInfo,
  responseReceived,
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

/**
 * Turns raw CDP network events into one Exchange per request hop.
 * A redirect chain shares one request id, so each hop becomes its own Exchange.
 * Extra-info events carry cookies and arrive in hop order, so they are matched by position.
 */
export function buildExchanges(events: RawEvent[]): Exchange[] {
  const exchanges: Exchange[] = [];
  const hopsById = new Map<string, Exchange[]>();
  const reqExtra = new Map<string, RequestExtraInfo[]>();
  const resExtra = new Map<string, ResponseExtraInfo[]>();

  const push = <T>(map: Map<string, T[]>, id: string, item: T) => {
    const list = map.get(id);
    if (list) list.push(item);
    else map.set(id, [item]);
  };

  for (const event of events) {
    switch (event.method) {
      case 'Network.requestWillBeSent': {
        const p = requestWillBeSent.safeParse(event.params);
        if (!p.success) break;
        const e = p.data;
        const hops = hopsById.get(e.requestId) ?? [];
        const previous = hops.at(-1);
        if (previous && e.redirectResponse) {
          previous.response = {
            status: e.redirectResponse.status,
            statusText: e.redirectResponse.statusText,
            headers: lowerKeys(e.redirectResponse.headers),
            mimeType: e.redirectResponse.mimeType,
          };
          previous.connection = connectionOf(e.redirectResponse);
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
        hops.push(ex);
        hopsById.set(e.requestId, hops);
        exchanges.push(ex);
        break;
      }
      case 'Network.requestWillBeSentExtraInfo': {
        const p = requestExtraInfo.safeParse(event.params);
        if (p.success) push(reqExtra, p.data.requestId, p.data);
        break;
      }
      case 'Network.responseReceivedExtraInfo': {
        const p = responseExtraInfo.safeParse(event.params);
        if (p.success) push(resExtra, p.data.requestId, p.data);
        break;
      }
      case 'Network.responseReceived': {
        const p = responseReceived.safeParse(event.params);
        const last = p.success ? hopsById.get(p.data.requestId)?.at(-1) : undefined;
        if (p.success && last) {
          last.response = {
            status: p.data.response.status,
            statusText: p.data.response.statusText,
            headers: lowerKeys(p.data.response.headers),
            mimeType: p.data.response.mimeType,
          };
          last.connection = connectionOf(p.data.response);
        }
        break;
      }
      case 'Network.loadingFailed': {
        const p = loadingFailed.safeParse(event.params);
        const last = p.success ? hopsById.get(p.data.requestId)?.at(-1) : undefined;
        if (p.success && last) {
          last.failure = {
            errorText: p.data.errorText,
            corsError: p.data.corsErrorStatus?.corsError,
            blockedReason: p.data.blockedReason,
            canceled: p.data.canceled,
          };
        }
        break;
      }
    }
  }

  for (const [id, hops] of hopsById) {
    const requests = reqExtra.get(id) ?? [];
    const responses = [...(resExtra.get(id) ?? [])];
    hops.forEach((hop, i) => {
      applyRequestExtra(hop, requests[i]);
      // Match responses in order, skipping any whose status does not fit this hop.
      while (responses.length && hop.response && responses[0]?.statusCode !== hop.response.status) {
        responses.shift();
      }
      if (hop.response) applyResponseExtra(hop, responses.shift());
    });
  }

  return exchanges.sort((a, b) => a.startedAt - b.startedAt);
}
