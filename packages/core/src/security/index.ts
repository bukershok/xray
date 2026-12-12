import { looksLikeJwt } from '../decode';
import { TOKEN_PARAMS } from '../knowledge';
import type { Recording } from '../model';
import { listConnections } from './connections';
import { cookieInventory } from './cookies';
import { listPageHeaders } from './headers';
import { cookieLines, tokenLines } from './overview-data';
import { clockLines } from './overview-clock';
import { connectionLines, headerLines } from './overview-network';
import { sessionClock } from './session-clock';
import { partyOf, partyRank } from '../sites';
import { tokenInventory } from './tokens';
import type { NoteTone, OverviewLine, SecurityReport, StoredItem } from './types';

export type {
  ChainLink,
  ChainRole,
  ClockItem,
  ClockKind,
  ClockStatus,
  ClockTick,
  CookieRecord,
  HeaderCheck,
  HeaderState,
  HostConnection,
  NoteTone,
  OverviewLine,
  PageHeaders,
  Party,
  SecurityHeaderId,
  SecurityNote,
  SecurityPart,
  SecurityReport,
  SessionClock,
  StoredItem,
  TokenPlace,
  TokenRecord,
  TokenUse,
} from './types';
export { SECURITY_HEADERS, type SecurityHeaderInfo } from './headers';
export { partyOf } from '../sites';

const TONE_RANK: Record<NoteTone, number> = { bad: 0, warn: 1, good: 2, neutral: 2 };

function storedItems(recording: Recording): StoredItem[] {
  return recording.storage
    .map((s) => ({
      area: s.area,
      origin: s.origin,
      key: s.key,
      holdsToken: looksLikeJwt(s.value) || TOKEN_PARAMS.has(s.key.toLowerCase()),
      at: s.writtenAt,
      party: partyOf(s.origin, recording.startUrl),
    }))
    .sort(
      (a, b) =>
        partyRank(a.party) - partyRank(b.party) || Number(b.holdsToken) - Number(a.holdsToken),
    );
}

/** How the session was protected: connections and encryption, headers, cookies, tokens, storage and the session clock. */
export function securityReport(recording: Recording): SecurityReport {
  const hosts = listConnections(recording);
  const cookies = cookieInventory(recording);
  const tokens = tokenInventory(recording);
  const storage = storedItems(recording);
  const headers = listPageHeaders(recording);
  const clock = sessionClock(recording, tokens);
  const overview: OverviewLine[] = [
    ...connectionLines(hosts),
    ...headerLines(headers),
    ...cookieLines(cookies),
    ...tokenLines(tokens, storage),
    ...clockLines(clock),
  ].sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
  return { overview, hosts, cookies, tokens, storage, headers, clock };
}
