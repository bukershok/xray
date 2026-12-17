import type { ChildProcess, SpawnOptions } from 'node:child_process';
import { createClient, type ChromeClient } from './client';
import { CLOSE_TIMEOUT_MS } from './limits';

export interface LaunchOptions {
  executable: string;
  /** Chrome's own data folder for this browser. Never the person's everyday profile. */
  profileDir: string;
  /** Stops Chrome from telling sites it is automated. Chrome then shows a warning bar. */
  hideAutomation: boolean;
  /** Without a window. For tests only. */
  headless?: boolean;
  extraArgs?: string[];
}

export type Spawn = (command: string, args: string[], options: SpawnOptions) => ChildProcess;

export interface RunningChrome {
  client: ChromeClient;
  /** Settles when the Chrome process has ended, for any reason. */
  exited: Promise<void>;
  /** Asks Chrome to close, and stops it if it does not. */
  close(): Promise<void>;
}

/**
 * The command line. The pipe is the only way in: no debugging port is opened, so no other
 * program on this computer can attach to this browser.
 */
export function chromeArgs(options: LaunchOptions): string[] {
  return [
    '--remote-debugging-pipe',
    `--user-data-dir=${options.profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    // The Xray browser is for recording: no syncing of an everyday account into it.
    '--disable-sync',
    ...(options.hideAutomation ? ['--disable-blink-features=AutomationControlled'] : []),
    ...(options.headless ? ['--headless=new'] : []),
    ...(options.extraArgs ?? []),
  ];
}

/** Starts Chrome and connects to it over file descriptors 3 (to Chrome) and 4 (from Chrome). */
export function launchChrome(options: LaunchOptions, spawn: Spawn): RunningChrome {
  const child = spawn(options.executable, chromeArgs(options), {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
  });
  const toChrome = child.stdio[3];
  const fromChrome = child.stdio[4];
  if (!toChrome || !fromChrome || !('write' in toChrome)) {
    child.kill();
    throw new Error('Xray could not open a private connection to Chrome.');
  }
  // A write to a Chrome that just ended must not take the app down with it.
  toChrome.on('error', () => undefined);
  const client = createClient({
    write: (text) => void toChrome.write(text),
    onData: (listener) => void fromChrome.on('data', listener),
  });
  const exited = new Promise<void>((resolve) => {
    child.once('exit', () => resolve());
    child.once('error', () => resolve());
  });
  void exited.then(() => client.close('Chrome was closed.'));

  const close = async (): Promise<void> => {
    if (child.exitCode !== null) return;
    void client.send('Browser.close').catch(() => undefined);
    const timer = setTimeout(() => child.kill(), CLOSE_TIMEOUT_MS);
    await exited;
    clearTimeout(timer);
  };
  return { client, exited, close };
}
