import type { BrowserWindow } from 'electron';
import { EVENTS } from '../../shared/channels';
import { CaptureSession } from '../capture/session';
import { normalizeStartUrl } from '../capture/url';
import type { RecordingsStore } from '../store/recordings-store';
import { handle } from './register';

/** The live recording session: start, stop, cancel and browser controls. */
export function registerCaptureHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  let capture: CaptureSession | undefined;

  const send = (channel: string, payload: unknown) => {
    const w = win();
    if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  };

  handle(win, 'capture:start', async (input) => {
    const w = win();
    if (!w) throw new Error('The app window is not open.');
    const target = normalizeStartUrl(input.url);
    if ('error' in target) throw new Error(target.error);
    await capture?.close();
    capture = await CaptureSession.start(w, { ...input, url: target.url }, (state) =>
      send(EVENTS.capture, state),
    );
    send(EVENTS.capture, capture.live());
  });

  handle(win, 'capture:stop', async () => {
    if (!capture) throw new Error('No recording is running.');
    const current = capture;
    capture = undefined;
    // Read the last live state before stop() destroys the browser view.
    const last = current.live();
    const recording = await current.stop();
    send(EVENTS.capture, { ...last, active: false });
    return store.save(recording);
  });

  handle(win, 'capture:cancel', async () => {
    await capture?.close();
    capture = undefined;
  });

  handle(win, 'capture:navigate', ({ url }) => {
    const target = normalizeStartUrl(url);
    if ('error' in target) throw new Error(target.error);
    capture?.navigate(target.url);
  });
  handle(win, 'capture:back', () => capture?.back());
  handle(win, 'capture:forward', () => capture?.forward());
  handle(win, 'capture:reload', () => capture?.reload());
  handle(win, 'capture:bounds', (bounds) => capture?.setBounds(bounds));
}
