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
    const input = schema ? schema.parse(raw) : undefined;
    return fn(input as Input<C>);
  });
}
