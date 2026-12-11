import type { XrayApi } from '../shared/ipc';

declare global {
  interface Window {
    xray: XrayApi;
  }
}

/** The bridge to the main process, set up by the preload script. */
export const api: XrayApi = window.xray;

/** Turns an error from the main process into a sentence for people. */
export function errorText(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  // Electron prefixes remote errors with the channel name.
  return raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
