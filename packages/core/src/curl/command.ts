import type { Exchange } from '../model';
import { requestParts, type CopyOptions } from './parts';

/** A shell string cannot hold this character. */
const NUL = '\0';
const LINE_BREAK = ' \\\n  ';

/** Single quotes keep everything literal in a POSIX shell; a quote inside is closed, escaped, reopened. */
function shellQuote(value: string): string {
  return `'${value.split(NUL).join('').replace(/'/g, `'\\''`)}'`;
}

/**
 * One request as a cURL command for a POSIX shell, with secrets hidden by the masking module:
 * cookie values, credentials and secret fields become placeholders such as <cookie value hidden>.
 * Every recorded value is single-quoted, so nothing in it can run as a command.
 */
export function curlCommand(exchange: Exchange, options: CopyOptions = {}): string {
  const { method, url, headers, body } = requestParts(exchange, options);
  const parts = [
    `curl --request ${shellQuote(method)}`,
    `--url ${shellQuote(url)}`,
    ...headers.map(([name, value]) => `--header ${shellQuote(`${name}: ${value}`)}`),
  ];
  if (body) parts.push(`--data-raw ${shellQuote(body)}`);
  return parts.join(LINE_BREAK);
}
