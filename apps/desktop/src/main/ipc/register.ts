import { ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { CHANNELS, type Channel } from '../../shared/ipc';

type Input<C extends Channel> = (typeof CHANNELS)[C] extends z.ZodType
  ? z.infer<(typeof CHANNELS)[C]>
  : undefined;

/**
 * Registers one handler. Requests are accepted only from the app window,
 * and their input is validated against the channel's schema.
 */
export function handle<C extends Channel>(
  win: () => BrowserWindow | undefined,
  channel: C,
  fn: (input: Input<C>) => unknown,
): void {
  ipcMain.handle(channel, async (event: IpcMainInvokeEvent, raw: unknown) => {
    if (event.sender !== win()?.webContents) throw new Error('Request from an unknown window.');
    const schema = CHANNELS[channel];
    const parsed = schema?.safeParse(raw);
    // The schema's own message is for developers; the person gets one plain sentence.
    if (parsed && !parsed.success) {
      throw new Error(`The app refused a request (${channel}) with unexpected data. Try again.`);
    }
    return fn(parsed?.data as Input<C>);
  });
}
