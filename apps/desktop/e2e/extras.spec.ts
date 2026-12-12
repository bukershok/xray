import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startLab } from '../../../lab/server.mjs';
import { launchApp, record, recordedPage, SHOTS, waitUntilQuiet } from './app';

let stopLab: () => Promise<unknown>;
test.beforeAll(() => {
  stopLab = startLab();
});
test.afterAll(async () => {
  await stopLab();
});

test('a sign-in step shows what was sent, copies masked, and records again into a compare', async () => {
  const { app, win } = await launchApp();
  await record(app, win, 'http://localhost:4102/dashboard', 'extras');

  // What you sent: each field with what it likely holds; the password stays hidden.
  await win.getByRole('tab', { name: /^Story/ }).click();
  await win
    .getByRole('button', { name: /sent your password/i })
    .first()
    .click();
  await win.getByRole('tab', { name: 'Request', exact: true }).click();
  const sent = win.locator('.sent-fields');
  await expect(sent).toContainText('Password or code');
  await expect(sent).not.toContainText('lab-password');
  await win.screenshot({ path: join(SHOTS, 'what-you-sent.png') });

  // Copy as cURL: masked by default.
  await win.getByRole('button', { name: 'cURL', exact: true }).click();
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(copied).toContain('curl --request');
  expect(copied).not.toContain('lab-password');

  // The Security tab opens on its overview and every part can be opened.
  await win.getByRole('tab', { name: /^Security/ }).click();
  const parts = win.getByRole('tablist', { name: 'Security parts' });
  for (const part of ['Connections', 'Headers', 'Cookies', 'Tokens', 'Storage']) {
    await parts.getByRole('tab', { name: new RegExp(`^${part}`) }).click();
    await expect(win.getByRole('alert')).toHaveCount(0);
  }
  await win.screenshot({ path: join(SHOTS, 'security-parts.png') });

  // Record again: the same address, then a compare with the first run.
  await win.getByRole('button', { name: 'Record again' }).click();
  await win.getByRole('button', { name: /Stop and review/ }).waitFor();
  const login = await recordedPage(app, 'http://127.0.0.1:4200/sso');
  await login.locator('#signin').click();
  await waitUntilQuiet(win);
  await win.getByRole('button', { name: /Stop and review/ }).click();
  await win.getByRole('button', { name: 'Back to recording' }).waitFor();
  await win.screenshot({ path: join(SHOTS, 'record-again-compare.png') });

  await app.close();
});
