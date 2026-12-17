import { z } from 'zod';
import type { RecordedExtension } from '@xray/core';
import type { LiveState } from '../../shared/ipc';
import type { XrayBrowser } from './browser';
import { ChromeCapture } from './capture';
import { launchChrome, type Spawn } from './launch';
import { WINDOW_TIMEOUT_MS } from './limits';
import { ChromeRecorder, type RecordScope } from './recorder';

/** What the start functions need from outside, so they can be tested without the real things. */
export interface StartDeps {
  newId: () => string;
  now: () => number;
  onLive: (state: LiveState) => void;
}

const loadedSchema = z.object({ id: z.string().regex(/^[a-p]{32}$/) });

function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** Builds the recorder and the capture around it, wired to each other. */
function build(
  client: XrayBrowser['client'],
  scope: RecordScope,
  deps: StartDeps,
  rest: Pick<
    ConstructorParameters<typeof ChromeCapture>[0],
    'sessionKind' | 'name' | 'startUrl' | 'browser' | 'extensions' | 'cleanUp'
  >,
): { recorder: ChromeRecorder; capture: ChromeCapture } {
  let changed = (): void => undefined;
  const recorder = new ChromeRecorder(client, scope, deps.now, () => changed());
  const capture = new ChromeCapture({
    ...rest,
    id: deps.newId(),
    recorder,
    now: deps.now,
    onLive: deps.onLive,
  });
  changed = () => capture.markChanged();
  return { recorder, capture };
}

/** "My session": records a tab that is already open, with its cookies and logins. */
export async function recordOpenTab(
  browser: XrayBrowser,
  input: { tabId: string; reload: boolean; name?: string },
  extensions: () => RecordedExtension[],
  deps: StartDeps,
): Promise<ChromeCapture> {
  const tab = browser.webTabs().find((t) => t.targetId === input.tabId);
  if (!tab) throw new Error('That tab is no longer open. Choose a tab from the list again.');
  const { recorder, capture } = build(
    browser.client,
    { isRoot: (info) => info.targetId === tab.targetId },
    deps,
    {
      sessionKind: 'current',
      name: input.name,
      startUrl: tab.url,
      browser: browser.version,
      extensions,
      cleanUp: async () => undefined,
    },
  );
  try {
    await recorder.start();
    await within(recorder.rootReady, WINDOW_TIMEOUT_MS, 'Chrome did not let Xray record that tab.');
    // Loads the page again, so the recording starts with the page itself and not in its middle.
    if (input.reload) await browser.client.send('Page.reload', {}, recorder.rootSession);
  } catch (error) {
    await capture.close();
    throw error;
  }
  return capture;
}

/** Closes every Incognito window. Chrome then deletes what the clean session gathered. */
async function closePrivateTabs(browser: XrayBrowser): Promise<void> {
  if (!browser.isRunning) return;
  const close = (targetId: string) =>
    browser.client.send('Target.closeTarget', { targetId }).catch(() => undefined);
  await Promise.all(browser.privateTabs().map((t) => close(t.targetId)));
}

/**
 * "Clean session": records a new Incognito window. It starts with no cookies and no site data,
 * and Chrome deletes what it gathered when its last Incognito window closes.
 */
export async function recordCleanSession(
  browser: XrayBrowser,
  input: { url: string; name?: string },
  extensions: () => RecordedExtension[],
  openIncognito: () => void,
  deps: StartDeps,
): Promise<ChromeCapture> {
  if (browser.privateTabs().length) {
    throw new Error(
      'The Xray browser already has an Incognito window open, so a new one would not start clean. Close it and try again.',
    );
  }
  const { recorder, capture } = build(
    browser.client,
    { isRoot: (info) => browser.isPrivate(info) },
    deps,
    {
      sessionKind: 'clean',
      name: input.name,
      startUrl: input.url,
      browser: browser.version,
      extensions,
      cleanUp: () => closePrivateTabs(browser),
    },
  );
  try {
    await recorder.start();
    // The window opens empty. Chrome itself starts the first load of a new window, before Xray
    // can listen, so the address is opened only once the recorder is attached.
    openIncognito();
    await within(
      recorder.rootReady,
      WINDOW_TIMEOUT_MS,
      'Chrome did not open an Incognito window. If your organization turned Incognito off, a clean session cannot be used.',
    );
    await browser.client.send('Page.navigate', { url: input.url }, recorder.rootSession);
  } catch (error) {
    await capture.close();
    throw error;
  }
  return capture;
}

export interface UnderTestInput {
  /** The folder of the unpacked extension. Chosen in a system dialog, never typed in the app. */
  folder: string;
  extension: { name: string; version: string };
  url: string;
  name?: string;
  executable: string;
  /** A new, empty folder. It is deleted when the recording ends. */
  profileDir: string;
  headless?: boolean;
}

/**
 * "Extension under test": a second Chrome with an empty throwaway profile and the one extension.
 * No accounts are in it. The whole browser is closed and its folder deleted at the end.
 */
export async function recordExtensionUnderTest(
  input: UnderTestInput,
  spawn: Spawn,
  removeFolder: (path: string) => Promise<void>,
  deps: StartDeps,
): Promise<ChromeCapture> {
  const chrome = launchChrome(
    {
      executable: input.executable,
      profileDir: input.profileDir,
      hideAutomation: false,
      headless: input.headless,
      extraArgs: ['about:blank'],
    },
    spawn,
  );
  let extensionId: string | undefined;
  const { recorder, capture } = build(
    chrome.client,
    { isRoot: () => true, extensionUnderTest: () => extensionId },
    deps,
    {
      sessionKind: 'throwaway',
      name: input.name,
      startUrl: input.url,
      browser: 'Google Chrome (throwaway)',
      extensions: () =>
        extensionId ? [{ id: extensionId, ...input.extension, underTest: true }] : [],
      cleanUp: async () => {
        await chrome.close();
        await removeFolder(input.profileDir);
      },
    },
  );
  // Closing the throwaway window ends the browser: the app must hear of it.
  void chrome.exited.then(() => capture.markChanged());
  try {
    await recorder.start();
    const loaded = await chrome.client.send('Extensions.loadUnpacked', { path: input.folder });
    const parsed = loadedSchema.safeParse(loaded);
    if (!parsed.success) throw new Error('Chrome could not load the extension from that folder.');
    extensionId = parsed.data.id;
    recorder.releaseHeldWorkers();
    await within(recorder.rootReady, WINDOW_TIMEOUT_MS, 'The throwaway browser did not open.');
    await chrome.client.send('Page.navigate', { url: input.url }, recorder.rootSession);
  } catch (error) {
    await capture.close();
    throw error;
  }
  return capture;
}
