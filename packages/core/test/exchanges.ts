// Small hand-made recordings for edge cases that the lab recordings do not cover.
import type { Exchange, Recording, SentCookie } from '../src';
import { analyze, type Finding } from '../src';

const STEP_MS = 100;

/** One request; the fields not given are those of a plain background GET. */
export function exchange(p: Partial<Exchange> & { url: string }): Exchange {
  return {
    id: p.url,
    requestId: p.id ?? p.url,
    hop: 0,
    method: 'GET',
    resourceType: 'Fetch',
    initiatorType: 'script',
    startedAt: 0,
    requestHeaders: {},
    cookiesSent: [],
    cookiesSet: [],
    ...p,
  };
}

/** A shown HTML page. */
export function page(url: string, headers: Record<string, string> = {}, status = 200): Exchange {
  return exchange({
    url,
    resourceType: 'Document',
    initiatorType: 'other',
    response: { status, statusText: '', headers, mimeType: 'text/html' },
  });
}

export function sentCookie(name: string, value: string, sameSite?: string): SentCookie {
  return {
    name,
    value,
    domain: 'x',
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite,
    blockedReasons: [],
  };
}

/** The requests in order, one every 100 ms, with unique ids. */
export function recordingOf(
  startUrl: string,
  exchanges: Exchange[],
  extra: Partial<Recording> = {},
): Recording {
  return {
    format: 'xray.recording',
    version: 1,
    id: 'hand-made',
    name: 'hand-made',
    startUrl,
    mode: 'normal',
    startedAt: 0,
    endedAt: exchanges.length * STEP_MS,
    browser: 'test',
    masked: false,
    exchanges: exchanges.map((ex, i) => ({ ...ex, id: `ex${i}`, startedAt: (i + 1) * STEP_MS })),
    storage: [],
    downloads: [],
    ...extra,
  };
}

export function findingsOf(rec: Recording, ruleId: string): Finding[] {
  return analyze(rec).findings.filter((f) => f.ruleId === ruleId);
}
