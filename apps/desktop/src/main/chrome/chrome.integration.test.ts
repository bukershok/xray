// Runs against the real Google Chrome and the login lab, which it starts itself (stop
// `npm run lab` first). Off by default: it needs Chrome installed. Turn it on with
// XRAY_CHROME_TESTS=1.
// Chrome hands a new Incognito window over to a running Chrome only when that one has windows,
// so the clean-session test also needs XRAY_CHROME_TESTS_WINDOWS=1. Chrome windows then show
// up on the screen for a few seconds.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Recording } from '@xray/core';
import { startLab } from '../../../../../lab/server.mjs';
import { XrayBrowser } from './browser';
import { findChrome } from './locate';
import {
  recordCleanSession,
  recordExtensionUnderTest,
  recordOpenTab,
  type StartDeps,
} from './start';

const executable = findChrome(process.platform, process.env, homedir(), existsSync);
const enabled = process.env['XRAY_CHROME_TESTS'] === '1' && !!executable;
const headless = process.env['XRAY_CHROME_TESTS_WINDOWS'] !== '1';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const remove = (path: string) =>
  rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
let ids = 0;
const deps: StartDeps = { newId: () => `test-${++ids}`, now: Date.now, onLive: () => undefined };
const urls = (rec: Recording) => rec.exchanges.map((ex) => ex.url);
const LEAKY = fileURLToPath(new URL('../../../../../lab/extensions/leaky', import.meta.url));

describe.runIf(enabled)('the Xray browser, against the real Chrome', () => {
  const profileDir = mkdtempSync(join(tmpdir(), 'xray-chrome-test-'));
  const browser = new XrayBrowser({ spawn, executable: executable!, profileDir }, () => undefined);

  let stopLab: () => Promise<unknown>;

  beforeAll(async () => {
    stopLab = startLab();
    await browser.open({ hideAutomation: false, headless });
    await browser.client.send('Target.createTarget', { url: 'http://localhost:4100/cors-demo' });
    await browser.client.send('Target.createTarget', {
      url: 'http://localhost:4101/cors-demo?other=1',
    });
    await wait(1500);
  }, 30_000);

  afterAll(async () => {
    await stopLab();
    await browser.close();
    remove(profileDir);
  });

  it('records one open tab, the frames in it and the window it opens, and no other tab', async () => {
    const tab = browser.webTabs().find((t) => t.url.includes(':4100/cors-demo'))!;
    const capture = await recordOpenTab(
      browser,
      { tabId: tab.targetId, reload: true },
      () => [],
      deps,
    );
    await wait(1500);
    const session = capture['options'].recorder.rootSession;
    const run = (expression: string) =>
      browser.client.send('Runtime.evaluate', { expression, userGesture: true }, session);
    await run(
      "const f=document.createElement('iframe');f.src='http://127.0.0.1:4200/api/public?frame=1';document.body.append(f);1",
    );
    await run("window.open('http://localhost:4101/cors-demo?popup=1');1");
    // A tab the recorded tab did not open: it must stay out of the recording.
    await browser.client.send('Target.createTarget', {
      url: 'http://localhost:4101/cors-demo?unrelated=1',
    });
    await wait(2500);
    const recording = await capture.stop();
    const seen = urls(recording);
    expect(recording.browserKind).toBe('chrome');
    expect(recording.sessionKind).toBe('current');
    expect(seen.filter((u) => u === 'http://localhost:4100/cors-demo')).toHaveLength(1);
    expect(seen).toContain('http://127.0.0.1:4200/api/public?frame=1');
    expect(seen).toContain('http://localhost:4101/cors-demo?popup=1');
    expect(seen.some((u) => u.includes('unrelated=1') || u.includes('other=1'))).toBe(false);
    // Each request once, though two sessions can report the same one.
    expect(new Set(recording.exchanges.map((ex) => ex.id)).size).toBe(recording.exchanges.length);
  }, 30_000);

  it.runIf(!headless)(
    'records a clean session in a real Incognito window and closes it at the end',
    async () => {
      const openIncognito = () =>
        void spawn(executable!, [`--user-data-dir=${profileDir}`, '--incognito', 'about:blank'], {
          stdio: 'ignore',
        });
      const capture = await recordCleanSession(
        browser,
        { url: 'http://localhost:4101/dashboard' },
        () => [],
        openIncognito,
        deps,
      );
      await wait(4000);
      expect(browser.privateTabs().length).toBeGreaterThan(0);
      const recording = await capture.stop();
      expect(recording.sessionKind).toBe('clean');
      expect(urls(recording)[0]).toBe('http://localhost:4101/dashboard');
      // Nothing was signed in: the first request carries no cookie.
      expect(recording.exchanges[0]?.cookiesSent).toEqual([]);
      await wait(500);
      expect(browser.privateTabs()).toEqual([]);
    },
    30_000,
  );

  it('records an extension under test alone, with its background, then deletes the profile', async () => {
    const throwaway = mkdtempSync(join(tmpdir(), 'xray-throwaway-test-'));
    const capture = await recordExtensionUnderTest(
      {
        folder: LEAKY,
        extension: { name: 'Lab extension: leaky', version: '1.0.0' },
        url: 'http://localhost:4101/dashboard',
        executable: executable!,
        profileDir: throwaway,
        headless,
      },
      spawn,
      async (path) => remove(path),
      deps,
    );
    await wait(6000);
    const recording = await capture.stop();
    expect(recording.sessionKind).toBe('throwaway');
    expect(recording.extensions).toEqual([
      expect.objectContaining({ name: 'Lab extension: leaky', underTest: true }),
    ]);
    expect(new Set(recording.extensionExchanges?.map((ex) => ex.extension?.via))).toEqual(
      new Set(['page', 'background']),
    );
    expect(urls(recording).some((u) => u.includes('stats.other.test'))).toBe(false);
    expect(existsSync(throwaway)).toBe(false);
  }, 40_000);
});
