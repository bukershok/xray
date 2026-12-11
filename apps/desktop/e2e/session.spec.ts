import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startLab } from '../../../lab/server.mjs';
import { browserView, expectViewOverSlot, launchApp, newDataFolder, record, SHOTS } from './app';

let stopLab: () => Promise<unknown>;
test.beforeAll(() => {
  stopLab = startLab();
});
test.afterAll(async () => {
  await stopLab();
});

test('records a broken login, explains it, and compares it with a working one', async () => {
  const { app, win } = await launchApp();
  await win.screenshot({ path: join(SHOTS, 'home.png') });

  await record(app, win, 'http://localhost:4100/dashboard', 'staging');
  const diagnosis = win.getByRole('region', { name: 'Diagnosis' });
  await expect(diagnosis).toContainText('sid');
  await expect(diagnosis).toContainText('not send it back');
  await win.screenshot({ path: join(SHOTS, 'review-staging.png') });

  await win.getByRole('tab', { name: /Findings/ }).click();
  await win.screenshot({ path: join(SHOTS, 'findings-staging.png') });
  await win.getByRole('tab', { name: /Story/ }).click();
  await win.getByRole('tab', { name: /Cookies/ }).click();
  await win.screenshot({ path: join(SHOTS, 'cookies-staging.png') });

  await record(app, win, 'http://localhost:4101/dashboard', 'prod');
  await expect(win.getByRole('region', { name: 'Diagnosis' })).not.toContainText(
    'not send it back',
  );
  await win.screenshot({ path: join(SHOTS, 'review-prod.png') });

  // Open the broken recording again and compare it with the working one.
  await win
    .getByRole('navigation')
    .getByRole('button', { name: /localhost:4100/ })
    .first()
    .click();
  await win.getByRole('region', { name: 'Diagnosis' }).waitFor();
  await win.getByRole('button', { name: 'Compare', exact: true }).click();
  await win.screenshot({ path: join(SHOTS, 'compare-picker.png') });
  await win.getByRole('dialog').getByRole('button', { name: 'Compare', exact: true }).click();
  const first = win.getByRole('region', { name: 'First difference' });
  await expect(first).toContainText('SameSite');
  await expect(first).toContainText('Strict');
  await expect(first).toContainText('Lax');
  await win.screenshot({ path: join(SHOTS, 'compare.png') });

  // Starting from the working run gives the same answer: the run with problems is shown first.
  await win
    .getByRole('navigation')
    .getByRole('button', { name: /localhost:4101/ })
    .click();
  await win.getByRole('region', { name: 'Diagnosis' }).waitFor();
  await win.getByRole('button', { name: 'Compare', exact: true }).click();
  await win.getByRole('dialog').getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(first).toContainText('Failing run');
  await expect(first.locator('.first-a')).toContainText('Strict');
  await expect(first.locator('.first-b')).toContainText('Lax');

  // Opening a review while recording hides the recorded page; coming back shows it again.
  await win.getByRole('button', { name: /New recording/ }).click();
  await win.fill('#start-url', 'http://localhost:4101/dashboard');
  await win.getByRole('button', { name: 'Start recording' }).click();
  await win.getByRole('button', { name: /Stop and review/ }).waitFor();
  await expectViewOverSlot(app, win);
  await win
    .getByRole('navigation')
    .getByRole('button', { name: /localhost:4100/ })
    .click();
  await win.getByRole('region', { name: 'Diagnosis' }).waitFor();
  await expect.poll(async () => (await browserView(app))?.visible).toBe(false);
  await win.getByRole('button', { name: /Recording in progress/ }).click();
  await expect
    .poll(() =>
      expectViewOverSlot(app, win).then(
        () => true,
        () => false,
      ),
    )
    .toBe(true);
  await win.getByRole('button', { name: 'Discard' }).click();
  await win.getByRole('button', { name: 'Discard recording?' }).click();
  await win.locator('#start-url').waitFor();
  expect(await browserView(app)).toBeNull();

  await win
    .getByRole('navigation')
    .getByRole('button', { name: /localhost:4100/ })
    .click();
  await win.getByRole('region', { name: 'Diagnosis' }).waitFor();
  await win.getByRole('button', { name: 'Compare', exact: true }).click();
  await win.getByRole('dialog').getByRole('button', { name: 'Compare', exact: true }).click();
  await win.emulateMedia({ colorScheme: 'dark' });
  await win.screenshot({ path: join(SHOTS, 'compare-dark.png') });
  await win.getByRole('button', { name: 'Back to recording' }).click();
  await win.getByRole('region', { name: 'Diagnosis' }).waitFor();
  await win.screenshot({ path: join(SHOTS, 'review-dark.png') });

  await app.close();
});

test('restricted mode blocks this computer and the local network', async () => {
  const { app, win } = await launchApp();
  await win.fill('#start-url', 'http://localhost:4100/dashboard');
  await win
    .getByRole('radio', { name: 'Restricted' })
    .or(win.getByRole('tab', { name: 'Restricted' }))
    .click();
  await win.getByRole('button', { name: 'Start recording' }).click();
  const rail = win.getByRole('complementary', { name: 'Live story' });
  await expect(rail).toContainText('Blocked by Xray', { timeout: 10_000 });
  await expect(rail).toContainText('localhost');
  await win.screenshot({ path: join(SHOTS, 'record-restricted.png') });
  await app.close();
});

test('a shared copy hides secret values and opens again', async () => {
  const { app, win } = await launchApp();
  await record(app, win, 'http://localhost:4100/dashboard', 'share');

  // Reveal the real sid value on this computer, so we can check it is not in the file.
  await win.getByRole('tab', { name: /Cookies/ }).click();
  await win.getByRole('button', { name: 'Show value' }).first().click();
  const realValue = (await win.locator('.secret-value').first().innerText()).trim();
  expect(realValue.length).toBeGreaterThan(8);

  const file = join(mkdtempSync(join(tmpdir(), 'xray-share-')), 'staging.xray');
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = (async () => ({
      canceled: false,
      filePath: path,
    })) as typeof dialog.showSaveDialog;
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [path],
    })) as typeof dialog.showOpenDialog;
  }, file);

  await win.getByRole('button', { name: 'Share masked copy' }).click();
  await expect(win.getByRole('status')).toContainText('Masked copy saved');
  const text = readFileSync(file, 'utf8');
  expect(text).toContain('"masked":true');
  expect(text).not.toContain(realValue);

  await win.getByRole('button', { name: 'Open shared recording' }).click();
  await expect(win.getByText('Shared copy, values masked')).toBeVisible();
  await expect(win.getByRole('region', { name: 'Diagnosis' })).toContainText('not send it back');
  await win.screenshot({ path: join(SHOTS, 'review-shared.png') });
  await app.close();
});

test('recordings are kept, encrypted, after the app restarts (keychain key code path; Playwright uses a mock keychain)', async () => {
  const userData = newDataFolder();
  const first = await launchApp({ userData, realKeychain: true });
  await record(first.app, first.win, 'http://localhost:4101/dashboard', 'persist');
  await first.app.close();

  const files = readdirSync(join(userData, 'recordings'));
  expect(files.filter((f) => f.endsWith('.xdat')).length).toBe(2); // one recording plus the index
  for (const f of files)
    expect(
      readFileSync(join(userData, 'recordings', f))
        .subarray(0, 5)
        .toString(),
    ).toBe('XRAY1');
  expect(existsSync(join(userData, 'key.bin'))).toBe(true);

  const second = await launchApp({ userData, realKeychain: true });
  await second.win
    .getByRole('navigation')
    .getByRole('button', { name: /localhost:4101/ })
    .click();
  await expect(second.win.getByRole('region', { name: 'Diagnosis' })).toContainText('No problems');
  await second.app.close();
});
