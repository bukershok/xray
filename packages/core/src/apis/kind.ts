import type { Exchange } from '../model';
import type { ApiKind } from './types';

/** Chrome resource types that are always API calls. Documents, scripts, styles and media are not. */
const KIND_BY_RESOURCE_TYPE = new Map<string, ApiKind>([
  ['Fetch', 'fetch'],
  ['XHR', 'xhr'],
  ['WebSocket', 'websocket'],
  ['EventSource', 'event-stream'],
  ['Ping', 'beacon'],
]);

/** 'Other' requests count only when they carry structured data. */
const OTHER_RESOURCE_TYPE = 'Other';
const API_CONTENT_TYPE = /json|protobuf|graphql/i;

/** blob:, data: and browser-internal addresses have no host to call. */
const NETWORK_SCHEME = /^(https?|wss?):/i;

function hasApiContentType(ex: Exchange): boolean {
  const types = [ex.response?.mimeType, ex.requestHeaders['content-type']];
  return types.some((t) => !!t && API_CONTENT_TYPE.test(t));
}

/** The kind of API call, or null when the exchange is not an API call. */
export function apiKindOf(ex: Exchange): ApiKind | null {
  if (!NETWORK_SCHEME.test(ex.url)) return null;
  const kind = KIND_BY_RESOURCE_TYPE.get(ex.resourceType);
  if (kind) return kind;
  if (ex.resourceType === OTHER_RESOURCE_TYPE && hasApiContentType(ex)) return 'other';
  return null;
}
