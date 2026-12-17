import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type {
  ChromeStatus,
  InstalledExtension,
  LiveState,
  PickExtensionResult,
  PickedExtension,
} from '../../shared/ipc';
import { XrayBrowser } from './browser';
import type { ChromeCapture } from './capture';
import { readInstalledExtensions } from './installed-extensions';
import { MAX_SETTINGS_FILE_BYTES } from './limits';
import { chromeIsManaged, findChrome } from './locate';
import { readPickedExtension } from './picked-extension';
import { turnOffBrowserSignIn } from './profile';
import type { ChromeSettingsStore } from './settings-store';
import {
  recordCleanSession,
  recordExtensionUnderTest,
  recordOpenTab,
  type StartDeps,
} from './start';

const THROWAWAY_PREFIX = 'chrome-throwaway-';
const NO_CHROME =
  'Google Chrome is not installed on this computer. Install Chrome to use the Xray browser, or record in the built-in browser.';

/** Reads a text file, or nothing when it is missing, too large or unreadable. */
function readSmallText(path: string): string | undefined {
  try {
    if (statSync(path).size > MAX_SETTINGS_FILE_BYTES) return undefined;
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
}

const removeFolder = (path: string) =>
  rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

export interface ChromeServiceOptions {
  /** The app's own data folder. The Xray browser's profile lives inside it. */
  dataDir: string;
  settings: ChromeSettingsStore;
  /** Called when the browser, its tabs or the chosen extension changed. */
  onStatus: (status: ChromeStatus) => void;
  onLive: (state: LiveState) => void;
}

/** Everything the app does with the Xray browser, behind a few plain methods. */
export class ChromeService {
  private readonly executable = findChrome(process.platform, process.env, homedir(), existsSync);
  private readonly managed = chromeIsManaged(process.platform, homedir(), existsSync) ?? null;
  private readonly profileDir: string;
  private readonly browser: XrayBrowser | undefined;
  private readonly deps: StartDeps;
  /** The folder of the extension to test. It never leaves the main process. */
  private picked: { folder: string; extension: PickedExtension } | undefined;
  private hideAutomation = false;
  private settingsLoaded = false;

  constructor(private readonly options: ChromeServiceOptions) {
    this.profileDir = join(options.dataDir, 'chrome-profile');
    this.browser = this.executable
      ? new XrayBrowser({ spawn, executable: this.executable, profileDir: this.profileDir }, () =>
          options.onStatus(this.status()),
        )
      : undefined;
    this.deps = { newId: randomUUID, now: Date.now, onLive: options.onLive };
    // A throwaway profile is deleted when its recording ends. One left by a crash goes now.
    void readdir(options.dataDir)
      .then((names) => names.filter((name) => name.startsWith(THROWAWAY_PREFIX)))
      .then((names) => Promise.all(names.map((name) => removeFolder(join(options.dataDir, name)))))
      .catch(() => undefined);
  }

  status(): ChromeStatus {
    const tabs = this.browser?.webTabs() ?? [];
    return {
      installed: !!this.executable,
      managed: this.managed,
      running: !!this.browser?.isRunning,
      tabs: tabs.map((t) => ({ id: t.targetId, title: t.title, url: t.url })),
      hideAutomation: this.hideAutomation,
      picked: this.picked?.extension ?? null,
    };
  }

  async freshStatus(): Promise<ChromeStatus> {
    await this.loadSettings();
    return this.status();
  }

  /** Starts the Xray browser if it is closed. */
  async open(): Promise<XrayBrowser> {
    if (!this.browser) throw new Error(NO_CHROME);
    if (!this.browser.isRunning) {
      await this.loadSettings();
      turnOffBrowserSignIn(this.profileDir, {
        readText: readSmallText,
        writeText: (path, text) => writeFileSync(path, text, 'utf8'),
        makeFolder: (path) => void mkdirSync(path, { recursive: true }),
      });
      await this.browser.open({ hideAutomation: this.hideAutomation });
    }
    return this.browser;
  }

  extensions(): InstalledExtension[] {
    return readInstalledExtensions(this.profileDir, readSmallText);
  }

  async setHideAutomation(on: boolean): Promise<ChromeStatus> {
    await this.options.settings.set({ hideAutomation: on });
    // The screen shows the saved choice. A running Chrome keeps what it started with.
    this.hideAutomation = on;
    this.options.onStatus(this.status());
    return this.status();
  }

  async recordTab(input: { tabId: string; reload: boolean; name?: string }) {
    return recordOpenTab(await this.open(), input, () => this.recorded(), this.deps);
  }

  async recordClean(input: { url: string; name?: string }): Promise<ChromeCapture> {
    const browser = await this.open();
    const openIncognito = () => {
      // A second start with the same profile folder only hands the request to the running
      // Chrome and ends. The arguments are fixed: nothing from the window reaches this command.
      const args = [`--user-data-dir=${this.profileDir}`, '--incognito', 'about:blank'];
      spawn(browser.deps.executable, args, { stdio: 'ignore' }).on('error', () => undefined);
    };
    return recordCleanSession(browser, input, () => this.recorded(), openIncognito, this.deps);
  }

  /** Remembers the folder a person chose in the system dialog, if it holds an extension. */
  pick(folder: string): PickExtensionResult {
    const read = readPickedExtension(folder, readSmallText);
    if ('error' in read) return { picked: false, error: read.error };
    this.picked = { folder, extension: read.extension };
    this.options.onStatus(this.status());
    return { picked: true, extension: read.extension };
  }

  async recordExtension(input: { url: string; name?: string }): Promise<ChromeCapture> {
    if (!this.executable) throw new Error(NO_CHROME);
    if (!this.picked) throw new Error('Choose the folder of the extension first.');
    const { name, version } = this.picked.extension;
    return recordExtensionUnderTest(
      {
        ...input,
        folder: this.picked.folder,
        extension: { name, version },
        executable: this.executable,
        profileDir: await mkdtemp(join(this.options.dataDir, THROWAWAY_PREFIX)),
      },
      spawn,
      removeFolder,
      this.deps,
    );
  }

  async close(): Promise<void> {
    await this.browser?.close();
  }

  private async loadSettings(): Promise<void> {
    if (this.settingsLoaded) return;
    this.settingsLoaded = true;
    this.hideAutomation = (await this.options.settings.get()).hideAutomation;
  }

  /** The extensions that were on in the browser, for the recording's own list. */
  private recorded() {
    return this.extensions()
      .filter((e) => e.enabled)
      .map(({ id, name, version }) => ({ id, name, version }));
  }
}
