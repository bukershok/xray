import type { BrowserWindow } from 'electron';
import type { RecordingsStore } from '../store/recordings-store';
import { registerAiHandlers } from './ai';
import type { CaptureSlot } from '../capture/active';
import type { ChromeSettingsStore } from '../chrome';
import { registerCaptureHandlers } from './capture';
import { registerChromeHandlers } from './chrome';
import { registerCompareHandlers } from './compare';
import { registerRecordingHandlers } from './recordings';
import { registerRequestHandlers } from './requests';
import { registerSharingHandlers } from './sharing';
import { registerVideoHandlers } from './video';

export interface HandlerOptions {
  store: RecordingsStore;
  /** The app's own data folder. */
  dataDir: string;
  chromeSettings: ChromeSettingsStore;
}

/**
 * Registers every channel the window may call, grouped by concern. Returns a function to call
 * when the app quits: it ends a running recording and closes the Xray browser.
 */
export function registerHandlers(
  win: () => BrowserWindow | undefined,
  { store, dataDir, chromeSettings }: HandlerOptions,
): () => Promise<void> {
  // One recording at a time, in the built-in browser or in the Xray browser.
  const slot: CaptureSlot = { current: undefined };
  registerRecordingHandlers(win, store);
  registerSharingHandlers(win, store);
  registerRequestHandlers(win, store);
  registerCompareHandlers(win, store);
  registerCaptureHandlers(win, store, slot);
  registerVideoHandlers(win);
  registerAiHandlers(win, store);
  return registerChromeHandlers(win, { dataDir, settings: chromeSettings, slot });
}
