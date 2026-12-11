import type { Exchange, Recording } from '../model';
import { hostOf, siteOf } from '../sites';
import type { Story } from '../story';
import { authOf } from './auth';
import { withGraphqlOperation } from './graphql';
import { apiKindOf } from './kind';
import { pageHostFinder } from './pages';
import { pathTemplate } from './template';
import type { ApiEndpoint, ApiHost, ApiKind, ApiReport } from './types';

/** Status codes from this one up are errors. */
const ERROR_STATUS_MIN = 400;
/** Status key for a call that got no answer because the network or the browser stopped it. */
const FAILED_STATUS = 'failed';
/** WebSocket addresses belong to the same site as the matching web address. */
const SOCKET_SCHEME = /^ws(s?):/i;

interface HostEntry {
  report: ApiHost;
  endpoints: Map<string, ApiEndpoint>;
}

function isFailed(ex: Exchange): boolean {
  const errorStatus = (ex.response?.status ?? 0) >= ERROR_STATUS_MIN;
  return errorStatus || (!!ex.failure && !ex.failure.canceled);
}

/** Canceled and unanswered calls have no status: they are counted in calls only. */
function statusKey(ex: Exchange): string | null {
  if (ex.response) return String(ex.response.status);
  return ex.failure && !ex.failure.canceled ? FAILED_STATUS : null;
}

function webSiteOf(url: string): string {
  return siteOf(url.replace(SOCKET_SCHEME, 'http$1:'));
}

function addDistinct<T>(list: T[], items: T[]): void {
  for (const item of items) if (!list.includes(item)) list.push(item);
}

function newHost(url: string, startSite: string): HostEntry {
  const site = webSiteOf(url);
  return {
    report: {
      host: hostOf(url),
      site,
      party: site === startSite ? 'first' : 'third',
      calledFrom: [],
      kinds: [],
      calls: 0,
      failed: 0,
      corsErrors: 0,
      endpoints: [],
    },
    endpoints: new Map(),
  };
}

function addToEndpoint(entry: HostEntry, ex: Exchange): void {
  const template = withGraphqlOperation(pathTemplate(ex.url), ex.postData);
  const key = `${ex.method} ${template}`;
  let endpoint = entry.endpoints.get(key);
  if (!endpoint) {
    endpoint = {
      method: ex.method,
      pathTemplate: template,
      calls: 0,
      statuses: {},
      failed: 0,
      sendsData: false,
      auth: [],
      exchangeIds: [],
    };
    entry.endpoints.set(key, endpoint);
  }
  endpoint.calls++;
  const status = statusKey(ex);
  if (status) endpoint.statuses[status] = (endpoint.statuses[status] ?? 0) + 1;
  if (isFailed(ex)) endpoint.failed++;
  if (ex.postData) endpoint.sendsData = true;
  addDistinct(endpoint.auth, authOf(ex));
  endpoint.exchangeIds.push(ex.id);
}

function addToHost(entry: HostEntry, ex: Exchange, kind: ApiKind, page: string | null): void {
  const host = entry.report;
  host.calls++;
  if (isFailed(ex)) host.failed++;
  if (ex.failure?.corsError) host.corsErrors++;
  addDistinct(host.kinds, [kind]);
  if (page) addDistinct(host.calledFrom, [page]);
  addToEndpoint(entry, ex);
}

function finish(entries: HostEntry[]): ApiHost[] {
  const hosts = entries.map(({ report, endpoints }) => ({
    ...report,
    endpoints: [...endpoints.values()].sort((a, b) => b.calls - a.calls),
  }));
  const partyRank = (h: ApiHost) => (h.party === 'first' ? 0 : 1);
  return hosts.sort((a, b) => partyRank(a) - partyRank(b) || b.calls - a.calls);
}

/**
 * Every API the recording called, grouped by API host and endpoint, with the pages that called
 * each one. Sorts are stable, so ties keep the order of first call.
 */
export function listApis(recording: Recording, story: Story): ApiReport {
  const startSite = webSiteOf(recording.startUrl);
  const pageOf = pageHostFinder(recording, story);
  const entries = new Map<string, HostEntry>();
  const byTime = [...recording.exchanges].sort((a, b) => a.startedAt - b.startedAt);
  let totalCalls = 0;
  for (const ex of byTime) {
    const kind = apiKindOf(ex);
    if (!kind) continue;
    const host = hostOf(ex.url);
    let entry = entries.get(host);
    if (!entry) {
      entry = newHost(ex.url, startSite);
      entries.set(host, entry);
    }
    addToHost(entry, ex, kind, pageOf(ex));
    totalCalls++;
  }
  return { hosts: finish([...entries.values()]), totalCalls };
}
