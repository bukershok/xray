import type { BrowserWindow } from 'electron';
import { EVENTS } from '../../shared/channels';
import type { CaptureSlot } from '../capture/active';
import { CaptureSession } from '../capture/session';
import { normalizeStartUrl } from '../capture/url';
import type { RecordingsStore } from '../store/recordings-store';
import { handle } from './register';

/** The live recording session: start, stop, cancel and browser controls. */
export function registerCaptureHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
  slot: CaptureSlot,
): void {
  /** The built-in browser, when that is where the recording runs. Only it can be steered. */
  const builtIn = () => (slot.current instanceof CaptureSession ? slot.current : undefined);

  const send = (channel: string, payload: unknown) => {
    const w = win();
    if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  };

  handle(win, 'capture:start', async (input) => {
    const w = win();
    if (!w) throw new Error('The app window is not open.');
    const target = normalizeStartUrl(input.url);
    if ('error' in target) throw new Error(target.error);
    await slot.current?.close();
    slot.current = await CaptureSession.start(w, { ...input, url: target.url }, (state) =>
      send(EVENTS.capture, state),
    );
    send(EVENTS.capture, slot.current.live());
  });

  handle(win, 'capture:stop', async () => {
    if (!slot.current) throw new Error('No recording is running.');
    const current = slot.current;
    slot.current = undefined;
    // Read the last live state before stop() destroys the browser view.
    const last = current.live();
    const recording = await current.stop();
    send(EVENTS.capture, { ...last, active: false });
    return store.save(recording);
  });

  handle(win, 'capture:cancel', async () => {
    const current = slot.current;
    slot.current = undefined;
    await current?.close();
  });

  handle(win, 'capture:navigate', ({ url }) => {
    const target = normalizeStartUrl(url);
    if ('error' in target) throw new Error(target.error);
    builtIn()?.navigate(target.url);
  });
  handle(win, 'capture:back', () => builtIn()?.back());
  handle(win, 'capture:forward', () => builtIn()?.forward());
  handle(win, 'capture:reload', () => builtIn()?.reload());
  handle(win, 'capture:bounds', (bounds) => builtIn()?.setBounds(bounds));
}
