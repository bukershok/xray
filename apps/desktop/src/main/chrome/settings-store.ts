import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';

/** Settings of the Xray browser that the person chose. Not secret. */
export interface ChromeSettings {
  /**
   * Starts Chrome so it does not tell sites it is automated. Some sites, Google sign-in among
   * them, refuse an automated browser. Chrome shows a warning bar when this is on. Off by default.
   */
  hideAutomation: boolean;
}

export interface ChromeSettingsStore {
  get(): Promise<ChromeSettings>;
  set(settings: ChromeSettings): Promise<void>;
}

const DEFAULTS: ChromeSettings = { hideAutomation: false };
const settingsFile = z.object({ hideAutomation: z.boolean() });

/** Reads the settings from a small JSON file. A missing or damaged file means the defaults. */
export function fileChromeSettings(file: string): ChromeSettingsStore {
  return {
    async get() {
      try {
        const parsed = settingsFile.safeParse(JSON.parse(await readFile(file, 'utf8')));
        return parsed.success ? parsed.data : DEFAULTS;
      } catch (e) {
        const missing = (e as NodeJS.ErrnoException).code === 'ENOENT';
        if (missing || e instanceof SyntaxError) return DEFAULTS;
        throw e;
      }
    },
    async set(settings) {
      await writeFile(file, JSON.stringify(settings), 'utf8');
    },
  };
}
