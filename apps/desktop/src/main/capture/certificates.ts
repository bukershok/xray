import { z } from 'zod';
import { CERTIFICATE_CHAIN_EVENT, MAX_CHAIN_CERTIFICATES, MAX_CHAIN_ORIGINS } from '@xray/core';
import type { RawEvent } from '@xray/core';

// Only the fields needed to spot a new encrypted connection. The rest of the event is ignored.
const tlsResponse = z.object({
  url: z.string(),
  connectionReused: z.boolean().optional(),
  securityDetails: z.object({ protocol: z.string() }).optional(),
});
const responseEvent = z.object({ response: tlsResponse });
const redirectEvent = z.object({ redirectResponse: tlsResponse });
const certificateAnswer = z.object({ tableNames: z.array(z.string()) });
/** Asks for one origin's chain at most this many times (each on a new connection). */
const MAX_CHAIN_TRIES = 3;

/** The answer that came over a new TLS connection, if this event carries one. */
function newTlsAnswer(method: string, params: unknown): z.infer<typeof tlsResponse> | undefined {
  // A redirect hop has no responseReceived of its own; its answer rides on the next request.
  const parsed =
    method === 'Network.responseReceived'
      ? responseEvent.safeParse(params).data?.response
      : method === 'Network.requestWillBeSent'
        ? redirectEvent.safeParse(params).data?.redirectResponse
        : undefined;
  return parsed?.securityDetails && parsed.connectionReused !== true ? parsed : undefined;
}

function originOf(url: string): string | undefined {
  try {
    const origin = new URL(url).origin;
    return origin.startsWith('https:') || origin.startsWith('wss:') ? origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Watches protocol events and, when an origin answers over a new TLS connection, asks the
 * browser for that origin's certificate chain, until it has one. The chain is added to the
 * recording as an extra event. Certificates are public, so nothing here is secret.
 */
export function certificateWatcher(
  getCertificate: (origin: string) => Promise<unknown>,
  record: (event: RawEvent) => void,
  now: () => number,
): (method: string, params: unknown) => void {
  const tries = new Map<string, number>();
  /** Origins with a chain, or with a question still open. */
  const busy = new Set<string>();
  const mayAsk = (origin: string) =>
    !busy.has(origin) &&
    (tries.get(origin) ?? 0) < MAX_CHAIN_TRIES &&
    (tries.has(origin) || tries.size < MAX_CHAIN_ORIGINS);
  return (method, params) => {
    const answer = newTlsAnswer(method, params);
    const origin = answer && originOf(answer.url);
    if (!origin || !mayAsk(origin)) return;
    tries.set(origin, (tries.get(origin) ?? 0) + 1);
    busy.add(origin);
    getCertificate(origin).then(
      (result) => {
        const parsed = certificateAnswer.safeParse(result);
        // A redirect-only host gets an empty answer; a later page from it may get the chain.
        if (!parsed.success || !parsed.data.tableNames.length) return void busy.delete(origin);
        const chain = parsed.data.tableNames.slice(0, MAX_CHAIN_CERTIFICATES);
        record({ t: now(), method: CERTIFICATE_CHAIN_EVENT, params: { origin, chain } });
      },
      () => {
        // The browser may hold no chain for this origin, or the page is gone already. The chain
        // is extra detail: the recording goes on, and the window says it was not given.
        busy.delete(origin);
      },
    );
  };
}
