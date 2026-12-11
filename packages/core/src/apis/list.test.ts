import { describe, expect, it } from 'vitest';
import type { Exchange, Recording } from '../model';
import { buildStory } from '../story';
import { listApis, type ApiReport } from '.';

const OK = { status: 200, statusText: 'OK', headers: {}, mimeType: 'application/json' };
const PAGE = 'https://app.example.com/home';

let nextId = 0;

function exchange(over: Partial<Exchange> & { url: string }): Exchange {
  nextId++;
  return {
    id: `ex-${nextId}`,
    requestId: `req-${nextId}`,
    hop: 0,
    method: 'GET',
    resourceType: 'Fetch',
    initiatorType: 'script',
    startedAt: nextId,
    requestHeaders: {},
    cookiesSent: [],
    cookiesSet: [],
    response: OK,
    ...over,
  };
}

function page(url = PAGE, startedAt = 0): Exchange {
  return exchange({ url, startedAt, resourceType: 'Document', initiatorType: 'other' });
}

function report(exchanges: Exchange[]): ApiReport {
  const recording: Recording = {
    format: 'xray.recording',
    version: 1,
    id: 'test',
    name: 'test',
    startUrl: exchanges[0]?.url ?? '',
    mode: 'normal',
    startedAt: 0,
    endedAt: 0,
    browser: 'test',
    masked: false,
    exchanges,
    storage: [],
    downloads: [],
  };
  return listApis(recording, buildStory(recording));
}

describe('listApis: what counts as an API call', () => {
  it('does not list pages, scripts, images or check requests', () => {
    const r = report([
      page(),
      exchange({ url: 'https://app.example.com/app.js', resourceType: 'Script' }),
      exchange({ url: 'https://app.example.com/logo.png', resourceType: 'Image' }),
      exchange({ url: 'https://api.example.com/x', resourceType: 'Preflight' }),
    ]);
    expect(r).toEqual({ hosts: [], totalCalls: 0 });
  });

  it('names each kind of call, including beacons', () => {
    const r = report([
      page(),
      exchange({ url: 'https://app.example.com/api/a', resourceType: 'XHR' }),
      exchange({ url: 'https://app.example.com/api/b', resourceType: 'Fetch' }),
      exchange({ url: 'https://app.example.com/collect', resourceType: 'Ping', postData: 'x=1' }),
      exchange({ url: 'wss://app.example.com/live', resourceType: 'WebSocket' }),
      exchange({ url: 'https://app.example.com/events', resourceType: 'EventSource' }),
      exchange({ url: 'https://app.example.com/rpc', resourceType: 'Other' }),
      exchange({
        url: 'https://app.example.com/robots.txt',
        resourceType: 'Other',
        response: { ...OK, mimeType: 'text/plain' },
      }),
    ]);
    const kinds = r.hosts[0]?.kinds;
    expect(kinds).toEqual(['xhr', 'fetch', 'beacon', 'websocket', 'event-stream', 'other']);
    expect(r.hosts.map((h) => h.host)).toEqual(['app.example.com']);
    expect(r.totalCalls).toBe(6);
  });
});

describe('listApis: hosts and direction', () => {
  it('marks first and third party and lists first party first', () => {
    const r = report([
      page(),
      exchange({ url: 'https://api.stripe.com/v1/charges', method: 'POST', postData: '{}' }),
      exchange({ url: 'https://api.stripe.com/v1/tokens', method: 'POST', postData: '{}' }),
      exchange({ url: 'https://api.example.com/me' }),
      exchange({ url: 'wss://app.example.com/socket', resourceType: 'WebSocket' }),
    ]);
    expect(r.hosts.map((h) => [h.host, h.party])).toEqual([
      ['api.example.com', 'first'],
      ['app.example.com', 'first'],
      ['api.stripe.com', 'third'],
    ]);
    expect(r.hosts[2]?.calledFrom).toEqual(['app.example.com']);
    expect(r.hosts[2]?.endpoints.every((e) => e.sendsData)).toBe(true);
  });

  it('takes the calling page from the initiator, else the last page before the call', () => {
    const r = report([
      page(PAGE, 0),
      exchange({ url: 'https://api.example.com/a', startedAt: 10 }),
      page('https://shop.example.net/cart', 20),
      exchange({ url: 'https://api.example.com/a', startedAt: 30 }),
      exchange({
        url: 'https://api.example.com/a',
        startedAt: 40,
        initiatorUrl: 'https://widget.example.org/frame',
      }),
    ]);
    expect(r.hosts[0]?.calledFrom).toEqual([
      'app.example.com',
      'shop.example.net',
      'widget.example.org',
    ]);
  });
});

describe('listApis: endpoints', () => {
  it('groups calls by method and path template, in time order', () => {
    const later = exchange({ url: 'https://app.example.com/api/users/2', startedAt: 50 });
    const earlier = exchange({ url: 'https://app.example.com/api/users/1', startedAt: 40 });
    const r = report([page(), later, earlier]);
    const endpoint = r.hosts[0]?.endpoints[0];
    expect(endpoint?.pathTemplate).toBe('/api/users/{id}');
    expect(endpoint?.calls).toBe(2);
    expect(endpoint?.exchangeIds).toEqual([earlier.id, later.id]);
  });

  it('counts answers and failures; canceled calls are neither', () => {
    const url = 'https://app.example.com/api/items';
    const r = report([
      page(),
      exchange({ url }),
      exchange({ url, response: { ...OK, status: 404 } }),
      exchange({
        url,
        response: undefined,
        failure: { errorText: 'net::ERR_FAILED', canceled: false },
      }),
      exchange({
        url,
        response: undefined,
        failure: { errorText: 'net::ERR_ABORTED', canceled: true },
      }),
    ]);
    const endpoint = r.hosts[0]?.endpoints[0];
    expect(endpoint?.statuses).toEqual({ '200': 1, '404': 1, failed: 1 });
    expect(endpoint?.failed).toBe(2);
    expect(endpoint?.calls).toBe(4);
    expect(r.hosts[0]?.failed).toBe(2);
  });

  it('counts a call that got an answer and then broke as failed', () => {
    const failure = { errorText: 'net::ERR_CONNECTION_RESET', canceled: false };
    const r = report([page(), exchange({ url: 'https://app.example.com/api/feed', failure })]);
    expect(r.hosts[0]?.endpoints[0]).toMatchObject({ statuses: { '200': 1 }, failed: 1 });
  });

  it('groups values that masking would hide under one {id}', () => {
    const r = report([
      page(),
      exchange({ url: 'https://app.example.com/api/reports/2024-01-15' }),
      exchange({ url: 'https://app.example.com/api/reports/2024-02-01' }),
      exchange({ url: 'https://app.example.com/api/session/abc.123:def456ghi789jkl' }),
      exchange({ url: 'https://app.example.com/api/session/xyz.987:uvw654rst321opq' }),
    ]);
    const endpoints = r.hosts[0]?.endpoints.map((e) => [e.pathTemplate, e.calls]);
    expect(endpoints).toEqual([
      ['/api/reports/{id}', 2],
      ['/api/session/{id}', 2],
    ]);
  });

  it('names the GraphQL operation without variables', () => {
    const postData = JSON.stringify({ operationName: 'GetCart', variables: { id: 'secret-1' } });
    const r = report([
      page(),
      exchange({ url: 'https://app.example.com/graphql', method: 'POST', postData }),
    ]);
    expect(r.hosts[0]?.endpoints[0]?.pathTemplate).toBe('/graphql (GetCart)');
  });
});

describe('listApis: auth', () => {
  function authOf(over: Partial<Exchange>): string[] | undefined {
    const r = report([page(), exchange({ url: 'https://app.example.com/api/x', ...over })]);
    return r.hosts[0]?.endpoints[0]?.auth;
  }

  it('tells the ways a call proves who is asking', () => {
    expect(authOf({})).toEqual(['none']);
    expect(authOf({ requestHeaders: { authorization: 'Basic dXNlcjpwYXNz' } })).toEqual(['basic']);
    expect(authOf({ requestHeaders: { authorization: 'Bearer abc123' } })).toEqual(['bearer']);
    expect(authOf({ requestHeaders: { 'x-api-key': 'k' } })).toEqual(['api-key']);
    expect(authOf({ url: 'https://app.example.com/api/x?apiKey=k' })).toEqual(['api-key']);
  });

  it('counts only cookies that were really sent', () => {
    const cookie = {
      value: 'v',
      domain: 'app.example.com',
      path: '/',
      httpOnly: true,
      secure: true,
    };
    const blocked = { ...cookie, name: 'a', blockedReasons: ['SameSiteLax'] };
    const sent = { ...cookie, name: 'b', blockedReasons: [] };
    expect(authOf({ cookiesSent: [blocked] })).toEqual(['none']);
    expect(authOf({ cookiesSent: [blocked, sent] })).toEqual(['cookie']);
  });
});
