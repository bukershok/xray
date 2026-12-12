import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

export const SHOTS =
  process.env.XRAY_SHOTS ?? join(import.meta.dirname, '..', 'test-results', 'shots');

export function newDataFolder(): string {
  return mkdtempSync(join(tmpdir(), 'xray-e2e-'));
}

/** Starts the built app with its own empty data folder and a fixed test key (no keychain prompt). */
export async function launchApp(
  options: { userData?: string; realKeychain?: boolean } = {},
): Promise<{ app: ElectronApplication; win: Page }> {
  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    XRAY_USER_DATA: options.userData ?? newDataFolder(),
  };
  if (options.realKeychain) delete env['XRAY_TEST_KEYS'];
  else env['XRAY_TEST_KEYS'] = '1';
  const app = await electron.launch({
    args: [join(import.meta.dirname, '..', 'out', 'main', 'index.js')],
    env,
  });
  const win = await app.firstWindow();
  await win.setViewportSize({ width: 1440, height: 900 }).catch(() => undefined);
  await win.waitForSelector('#start-url');
  return { app, win };
}

/** The recorded page is a separate view; find it by its address. */
export async function recordedPage(app: ElectronApplication, prefix: string): Promise<Page> {
  for (let i = 0; i < 100; i++) {
    const page = app
      .context()
      .pages()
      .find((p) => p.url().startsWith(prefix));
    if (page) return page;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No recorded page at ${prefix}`);
}

/** Where the native recorded view really is, read from the main process. */
export async function browserView(app: ElectronApplication) {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    const view = win?.contentView.children[0];
    return view ? { ...view.getBounds(), visible: view.getVisible() } : null;
  });
}

/** The recorded view must sit exactly over the placeholder in the interface. */
export async function expectViewOverSlot(app: ElectronApplication, win: Page): Promise<void> {
  const slot = await win.getByLabel('Recorded browser').boundingBox();
  const view = await browserView(app);
  if (!slot || !view?.visible) throw new Error(`Recorded view not shown: ${JSON.stringify(view)}`);
  for (const k of ['x', 'y', 'width', 'height'] as const) {
    if (Math.abs(view[k] - slot[k]) > 1) {
      throw new Error(`Recorded view ${k} is ${view[k]}, placeholder is ${slot[k]}`);
    }
  }
}

/** Waits until the recorded page stops making requests: the request count holds still. */
export async function waitUntilQuiet(win: Page): Promise<void> {
  const count = win.getByRole('complementary', { name: 'Live story' }).locator('.live-count');
  let last = '';
  await expect
    .poll(
      async () => {
        const now = await count.innerText();
        const still = now === last && !now.startsWith('0 ');
        last = now;
        return still;
      },
      { intervals: [800], timeout: 20_000 },
    )
    .toBe(true);
}

export async function record(
  app: ElectronApplication,
  win: Page,
  url: string,
  name: string,
  signIn = true,
): Promise<void> {
  if (!(await win.locator('#start-url').isVisible()))
    await win.getByRole('button', { name: /New recording/ }).click();
  await win.fill('#start-url', url);
  await win.getByRole('button', { name: 'Start recording' }).click();
  await win.getByRole('button', { name: /Stop and review/ }).waitFor();
  // The native view is placed a moment after the interface draws its frame.
  await expect
    .poll(() =>
      expectViewOverSlot(app, win).then(
        () => true,
        () => false,
      ),
    )
    .toBe(true);
  if (signIn) {
    const login = await recordedPage(app, 'http://127.0.0.1:4200/sso');
    await login.locator('#signin').click();
  }
  await waitUntilQuiet(win);
  await win.screenshot({ path: join(SHOTS, `record-${name}.png`) });
  await win.getByRole('button', { name: /Stop and review/ }).click();
  await win
    .getByRole('region', { name: 'Diagnosis' })
    .waitFor()
    .catch(async (e: unknown) => {
      await win.screenshot({ path: join(SHOTS, `failed-${name}.png`) });
      console.log(await win.locator('body').innerText());
      throw e;
    });
}

/** Compare sits in the review's "More" menu, next to Report and Delete. */
export async function openCompare(win: Page): Promise<void> {
  await win.getByRole('button', { name: 'More', exact: true }).click();
  await win.getByRole('menuitem', { name: 'Compare' }).click();
}
