import type { BrowserWindow } from 'electron';
import type { RecordingsStore } from '../store/recordings-store';
import { registerCaptureHandlers } from './capture';
import { registerCompareHandlers } from './compare';
import { registerRecordingHandlers } from './recordings';
import { registerRequestHandlers } from './requests';
import { registerSharingHandlers } from './sharing';

/** Registers every channel the window may call, grouped by concern. */
export function registerHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  registerRecordingHandlers(win, store);
  registerSharingHandlers(win, store);
  registerRequestHandlers(win, store);
  registerCompareHandlers(win, store);
  registerCaptureHandlers(win, store);
}
