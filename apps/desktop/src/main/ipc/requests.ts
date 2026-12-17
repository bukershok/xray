import { clipboard, type BrowserWindow } from 'electron';
import { curlCommand, everyExchange, rawHttpRequest } from '@xray/core';
import type { RecordingsStore } from '../store/recordings-store';
import { handle } from './register';

/**
 * Copies one request for a proxy tool or a terminal. Masked unless the person confirmed real
 * values (the exception in CLAUDE.md): the text goes only to the clipboard, never to a log or file.
 */
export function registerRequestHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  handle(win, 'request:copy', async ({ id, exchangeId, format, real }) => {
    const exchange = everyExchange(await store.load(id)).find((e) => e.id === exchangeId);
    if (!exchange) throw new Error('That request is not in this recording.');
    const build = format === 'curl' ? curlCommand : rawHttpRequest;
    clipboard.writeText(build(exchange, { real }));
  });
}
