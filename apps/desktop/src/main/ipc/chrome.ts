import { dialog, type BrowserWindow } from 'electron';
import { EVENTS } from '../../shared/channels';
import type { PickExtensionResult } from '../../shared/ipc';
import type { CaptureSlot } from '../capture/active';
import { normalizeStartUrl } from '../capture/url';
import { ChromeCapture, ChromeService, type ChromeSettingsStore } from '../chrome';
import { handle } from './register';

function checkedUrl(input: string): string {
  const target = normalizeStartUrl(input);
  if ('error' in target) throw new Error(target.error);
  return target.url;
}

export interface ChromeHandlerOptions {
  /** The app's own data folder. The Xray browser's profile lives inside it. */
  dataDir: string;
  settings: ChromeSettingsStore;
  slot: CaptureSlot;
}

type Win = () => BrowserWindow | undefined;

/** The four ways the window can start a recording in Chrome. One recording runs at a time. */
function registerRecordHandlers(win: Win, service: ChromeService, slot: CaptureSlot): void {
  const begin = async (start: () => Promise<ChromeCapture>): Promise<void> => {
    await slot.current?.close();
    slot.current = undefined;
    const capture = await start();
    slot.current = capture;
    const w = win();
    if (w && !w.isDestroyed()) w.webContents.send(EVENTS.capture, capture.live());
  };
  handle(win, 'chrome:record-tab', (input) => begin(() => service.recordTab(input)));
  handle(win, 'chrome:record-clean', ({ url, name }) =>
    begin(() => service.recordClean({ url: checkedUrl(url), name })),
  );
  handle(win, 'chrome:record-extension', ({ url, name }) =>
    begin(() => service.recordExtension({ url: checkedUrl(url), name })),
  );
  handle(win, 'chrome:pick-extension', async (): Promise<PickExtensionResult> => {
    const w = win();
    if (!w) return { picked: false };
    // The folder is chosen in a system dialog. The window cannot name a path itself.
    const chosen = await dialog.showOpenDialog(w, {
      title: 'Choose the folder of the extension to test',
      properties: ['openDirectory'],
    });
    const folder = chosen.filePaths[0];
    return chosen.canceled || !folder ? { picked: false } : service.pick(folder);
  });
}

/**
 * The Xray browser: open it, list its tabs and extensions, and start a recording in it.
 * Returns a function that ends a running recording and closes the browser, for when the app quits.
 */
export function registerChromeHandlers(
  win: Win,
  { dataDir, settings, slot }: ChromeHandlerOptions,
): () => Promise<void> {
  const send = (channel: string, payload: unknown) => {
    const w = win();
    if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  };
  const service = new ChromeService({
    dataDir,
    settings,
    onStatus: (status) => {
      // A closed tab or a closed browser changes what the recording screen says.
      if (slot.current instanceof ChromeCapture) slot.current.markChanged();
      send(EVENTS.chrome, status);
    },
    onLive: (state) => send(EVENTS.capture, state),
  });

  handle(win, 'chrome:status', () => service.freshStatus());
  handle(win, 'chrome:open', async () => {
    await service.open();
    return service.status();
  });
  handle(win, 'chrome:extensions', () => service.extensions());
  handle(win, 'chrome:hide-automation', ({ on }) => service.setHideAutomation(on));
  registerRecordHandlers(win, service, slot);

  return async () => {
    await slot.current?.close().catch(() => undefined);
    await service.close();
  };
}
