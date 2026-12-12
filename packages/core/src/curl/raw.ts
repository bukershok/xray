import type { Exchange } from '../model';
import { oneLine, requestParts, type CopyOptions } from './parts';

const CRLF = '\r\n';
const HTTP_VERSION = 'HTTP/1.1';

/**
 * One request as raw HTTP/1.1, ready to paste into Burp Repeater or Caido Replay. Masked unless
 * real values were asked for. Host comes first and Content-Length is worked out again.
 */
export function rawHttpRequest(exchange: Exchange, options: CopyOptions = {}): string {
  const { method, url, headers, body } = requestParts(exchange, options);
  const target = new URL(url);
  // From the text, not the parsed address, so placeholders stay readable. Browsers never send "#".
  const path = url.slice(target.origin.length).split('#')[0] || '/';
  const lines = [
    `${oneLine(method)} ${oneLine(path)} ${HTTP_VERSION}`,
    `Host: ${oneLine(target.host)}`,
    ...headers.filter(([name]) => name.toLowerCase() !== 'host').map(([n, v]) => `${n}: ${v}`),
  ];
  if (body) lines.push(`Content-Length: ${new TextEncoder().encode(body).length}`);
  return `${lines.join(CRLF)}${CRLF}${CRLF}${body ?? ''}`;
}
