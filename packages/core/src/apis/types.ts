import type { Party } from '../sites';
/** How a call proved who is asking. 'none' when nothing was sent. */
export type ApiAuth = 'bearer-jwt' | 'bearer' | 'cookie' | 'api-key' | 'basic' | 'none';

/** How the page made the call. 'beacon' is navigator.sendBeacon (Chrome names it Ping). */
export type ApiKind = 'fetch' | 'xhr' | 'websocket' | 'event-stream' | 'beacon' | 'other';

export interface ApiEndpoint {
  method: string;
  /** Path with ids, numbers, emails and tokens replaced by {id}, e.g. /api/users/{id}/orders. Query left out. */
  pathTemplate: string;
  calls: number;
  /** Status code (or 'failed') to count. */
  statuses: Record<string, number>;
  /** Answers with status 400 or more, and network failures that were not canceled. */
  failed: number;
  /** True when any call sent a request body. */
  sendsData: boolean;
  /** Distinct, in order of first seen. */
  auth: ApiAuth[];
  /** recording.exchanges[].id, in time order. */
  exchangeIds: string[];
}

export interface ApiHost {
  /** With port, as hostOf gives it. */
  host: string;
  /** As siteOf gives it. For ws:// and wss:// the matching http:// or https:// site, so a socket on the page's own site is first party. */
  site: string;
  /** 'first' when the API is on the same site as the page that started the recording (recording.startUrl), else 'third'. */
  party: Party;
  /** Hosts of the pages that called this API (from initiatorUrl, else the last Document before the call). Direction: page → API. */
  calledFrom: string[];
  kinds: ApiKind[];
  calls: number;
  failed: number;
  /** Calls the browser blocked because of CORS. */
  corsErrors: number;
  /** Most calls first. */
  endpoints: ApiEndpoint[];
}

export interface ApiReport {
  /** First-party first, then most calls. */
  hosts: ApiHost[];
  totalCalls: number;
}
