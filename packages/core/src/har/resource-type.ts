import type { HarEntry } from './schema';

/** The browser's names for request types, as the model uses them. */
export const OTHER_TYPE = 'Other';
const PREFLIGHT_TYPE = 'Preflight';
const WEBSOCKET_TYPE = 'WebSocket';
const XHR_TYPE = 'XHR';

/** Chrome writes its type in lower case in _resourceType. */
const BY_CHROME_TYPE = new Map(
  [
    'Document',
    'Stylesheet',
    'Image',
    'Media',
    'Font',
    'Script',
    'TextTrack',
    'XHR',
    'Fetch',
    'Prefetch',
    'EventSource',
    'WebSocket',
    'Manifest',
    'SignedExchange',
    'Ping',
    'CSPViolationReport',
    'Preflight',
    'Other',
  ].map((t) => [t.toLowerCase(), t]),
);

/** The Sec-Fetch-Dest header says what the request is for. "empty" is a script's call. */
const BY_FETCH_DEST = new Map([
  ['document', 'Document'],
  ['iframe', 'Document'],
  ['frame', 'Document'],
  ['script', 'Script'],
  ['worker', 'Script'],
  ['style', 'Stylesheet'],
  ['image', 'Image'],
  ['font', 'Font'],
  ['audio', 'Media'],
  ['video', 'Media'],
  ['track', 'TextTrack'],
  ['manifest', 'Manifest'],
  ['empty', 'Fetch'],
]);

const BY_MIME_TYPE: ReadonlyArray<[RegExp, string]> = [
  [/html/, 'Document'],
  [/javascript|ecmascript/, 'Script'],
  [/css/, 'Stylesheet'],
  [/^image\//, 'Image'],
  [/^font\/|woff/, 'Font'],
  [/^(audio|video)\//, 'Media'],
  [/event-stream/, 'EventSource'],
  [/json|xml|^text\/plain/, 'Fetch'],
];

const WEBSOCKET_SCHEME = /^wss?:/;

/** A best guess from what any browser or proxy writes: headers, then the answer's type. */
function guessType(entry: HarEntry, headers: Record<string, string>): string {
  if (entry.request.method.toUpperCase() === 'OPTIONS' && headers['access-control-request-method'])
    return PREFLIGHT_TYPE;
  if (WEBSOCKET_SCHEME.test(entry.request.url) || headers['upgrade']?.toLowerCase() === 'websocket')
    return WEBSOCKET_TYPE;
  if (headers['sec-fetch-mode'] === 'navigate') return 'Document';
  const dest = BY_FETCH_DEST.get(headers['sec-fetch-dest'] ?? '');
  if (dest) return dest === 'Fetch' && headers['x-requested-with'] ? XHR_TYPE : dest;
  if (headers['x-requested-with']?.toLowerCase() === 'xmlhttprequest') return XHR_TYPE;
  const mime = (entry.response.content?.mimeType ?? '').toLowerCase();
  return BY_MIME_TYPE.find(([pattern]) => pattern.test(mime))?.[1] ?? OTHER_TYPE;
}

/** The request type: Chrome's own when it wrote one, else a best guess. */
export function resourceTypeOf(entry: HarEntry, headers: Record<string, string>): string {
  const chrome = entry._resourceType
    ? BY_CHROME_TYPE.get(entry._resourceType.toLowerCase())
    : undefined;
  return chrome ?? guessType(entry, headers);
}
