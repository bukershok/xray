import { looksLikeJwt } from '../decode';
import { TOKEN_PARAMS } from '../knowledge';
import type { Recording } from '../model';
import { listConnections } from './connections';
import { cookieInventory } from './cookies';
import { tokenInventory } from './tokens';
import type { SecurityReport } from './types';

export type {
  CookieRecord,
  HostConnection,
  NoteTone,
  SecurityNote,
  SecurityReport,
  StoredItem,
  TokenPlace,
  TokenRecord,
} from './types';

/** How the session was protected: connections and encryption, cookies, tokens and storage. */
export function securityReport(recording: Recording): SecurityReport {
  return {
    hosts: listConnections(recording),
    cookies: cookieInventory(recording),
    tokens: tokenInventory(recording),
    storage: recording.storage.map((s) => ({
      area: s.area,
      origin: s.origin,
      key: s.key,
      holdsToken: looksLikeJwt(s.value) || TOKEN_PARAMS.has(s.key.toLowerCase()),
      at: s.writtenAt,
    })),
  };
}
