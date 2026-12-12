import { analyze, markdownReport, maskRecording, type Exchange, type Recording } from '@xray/core';
import { MAX_CELL_LENGTH, MAX_CONTEXT_REQUESTS, MAX_HEADER_NAMES } from './limits';

/** The masked text sent to Claude about one recording, and how much of it was shortened. */
export interface AiContext {
  text: string;
  sentRequests: number;
  totalRequests: number;
}

/** Below space, and from DEL to the end of the second control block: line breaks and controls. */
const FIRST_PRINTABLE = 0x20;
const DELETE = 0x7f;
const LAST_CONTROL = 0x9f;
/** Invisible marks that can hide or reorder text, e.g. right-to-left override. */
const INVISIBLE = /[\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2069\ufeff]/;
/** A pipe would start a new table cell; a backtick could start code. */
const TABLE_SPECIAL = /[|`]/;
const SPACES = /\s+/g;
const NO_STEP = '-';
const NO_NAMES = '(none)';

function isUnsafe(ch: string): boolean {
  const code = ch.charCodeAt(0);
  const control = code < FIRST_PRINTABLE || (code >= DELETE && code <= LAST_CONTROL);
  return control || INVISIBLE.test(ch) || TABLE_SPECIAL.test(ch);
}

/** Recorded text is untrusted: one line, no table characters, limited length. */
function cell(value: string): string {
  const flat = Array.from(value, (ch) => (isUnsafe(ch) ? ' ' : ch))
    .join('')
    .replace(SPACES, ' ')
    .trim();
  return flat.length > MAX_CELL_LENGTH ? `${flat.slice(0, MAX_CELL_LENGTH - 1)}…` : flat;
}

/** Header names only: their values can hold secrets even after masking is improved. */
function headerNames(headers: Record<string, string> | undefined): string {
  const names = [...new Set(Object.keys(headers ?? {}).map((n) => cell(n.toLowerCase())))];
  if (names.length === 0) return NO_NAMES;
  const shown = names.slice(0, MAX_HEADER_NAMES);
  const rest = names.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ');
}

function answerOf(ex: Exchange): string {
  if (ex.response) return String(ex.response.status);
  return ex.failure ? 'failed' : 'no answer';
}

function requestRow(ex: Exchange, n: number, step: number | undefined): string {
  const cells = [
    String(n),
    step === undefined ? NO_STEP : String(step),
    cell(ex.method),
    cell(ex.url),
    answerOf(ex),
    cell(ex.resourceType),
    headerNames(ex.requestHeaders),
    headerNames(ex.response?.headers),
  ];
  return `| ${cells.join(' | ')} |`;
}

function requestTable(masked: Recording): { lines: string[]; sent: number } {
  const steps = new Map(analyze(masked).story.steps.map((s) => [s.id, s.index]));
  const shown = masked.exchanges.slice(0, MAX_CONTEXT_REQUESTS);
  const total = masked.exchanges.length;
  const note =
    shown.length < total
      ? `Xray sent the first ${shown.length} of ${total} requests.`
      : `All ${total} requests are listed.`;
  const lines = [
    '## Requests',
    '',
    note,
    '',
    '| # | Step | Method | Address (masked) | Answer | Type | Request header names | Response header names |',
    '| - | - | - | - | - | - | - | - |',
    ...shown.map((ex, i) => requestRow(ex, i + 1, steps.get(ex.id))),
  ];
  return { lines, sent: shown.length };
}

/**
 * Builds what Claude reads about a recording. Every part comes from the masked copy: the
 * report masks the recording itself, and the request table is built from maskRecording's output.
 * The result has no clock or random parts, so the same recording always gives the same text.
 */
export function buildAiContext(recording: Recording): AiContext {
  const masked = maskRecording(recording).recording;
  const table = requestTable(masked);
  const text = [markdownReport(recording).trimEnd(), '', ...table.lines].join('\n');
  return { text, sentRequests: table.sent, totalRequests: masked.exchanges.length };
}
