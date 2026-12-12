import type { Exchange, Recording } from '../model';
import type { CookieJar } from './cookies';
import { markCorsFailures } from './cors';
import { entryToExchange } from './exchange';
import { readHar } from './read';
import { joinRedirects } from './redirects';
import type { HarEntry, HarTool } from './schema';

/** What the app knows about the file; the rest comes from the file itself. */
export interface HarMeta {
  id: string;
  name: string;
}

export type HarResult =
  | {
      ok: true;
      recording: Recording;
      /** Entries left out: not HAR-shaped, or not a web request (e.g. data: addresses). */
      skipped: number;
    }
  | { ok: false; error: string };

/** Tool names are words ("Burp Suite Professional"), versions are numbers. Masking keeps them. */
const TOOL_NAME = /^[A-Za-z][A-Za-z .]{0,40}$/;
const TOOL_VERSION = /^\d[\d.]{0,20}$/;
const UNKNOWN_TOOL = 'an unknown tool';
const DOCUMENT_TYPE = 'Document';

function toolText(tool: HarTool | undefined): string {
  if (!tool || !TOOL_NAME.test(tool.name)) return `Imported HAR file from ${UNKNOWN_TOOL}`;
  const version = tool.version && TOOL_VERSION.test(tool.version) ? ` ${tool.version}` : '';
  return `Imported HAR file from ${tool.name}${version}`;
}

function endOf(entries: readonly HarEntry[]): number {
  return entries.reduce(
    (end, e) => Math.max(end, Date.parse(e.startedDateTime) + Math.max(0, e.time ?? 0)),
    0,
  );
}

function buildExchanges(entries: readonly HarEntry[]): Exchange[] {
  const jar: CookieJar = new Map();
  const exchanges = entries.flatMap((entry, i) => entryToExchange(entry, i, jar) ?? []);
  joinRedirects(exchanges);
  markCorsFailures(exchanges);
  return exchanges;
}

/**
 * Turns the text of a HAR 1.2 file (from Chrome, Firefox, Burp and others) into a recording.
 * A HAR file has no cookie block reasons, storage or TLS details, so the recording is marked
 * `source: 'har'` and the app says "not available" for them. Response bodies are not read.
 */
export function harToRecording(text: string, meta: HarMeta): HarResult {
  const read = readHar(text);
  if (!read.ok) return read;
  const entries = [...read.entries].sort(
    (a, b) => Date.parse(a.startedDateTime) - Date.parse(b.startedDateTime),
  );
  const exchanges = buildExchanges(entries);
  const first = exchanges.find((ex) => ex.resourceType === DOCUMENT_TYPE) ?? exchanges[0];
  if (!first) {
    return {
      ok: false,
      error:
        'This HAR file has no web requests (http or https addresses). Export the Network tab again while the page loads.',
    };
  }
  const recording: Recording = {
    format: 'xray.recording',
    version: 1,
    id: meta.id,
    name: meta.name,
    startUrl: first.url,
    mode: 'normal',
    startedAt: exchanges[0]?.startedAt ?? first.startedAt,
    endedAt: endOf(entries),
    browser: toolText(read.tool),
    masked: false,
    source: 'har',
    exchanges,
    storage: [],
    downloads: [],
  };
  return { ok: true, recording, skipped: read.invalid + entries.length - exchanges.length };
}
