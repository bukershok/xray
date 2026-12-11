import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startLab } from '../../../lab/server.mjs';
import { launchApp, record, SHOTS } from './app';

let stopLab: () => Promise<unknown>;
test.beforeAll(() => {
  stopLab = startLab();
});
test.afterAll(async () => {
  await stopLab();
});

/** The smallest window the app allows (see the main process). */
const SMALL = { width: 1080, height: 680 };

test('a long session stays readable and scrollable in the smallest window', async () => {
  test.setTimeout(120_000);
  const { app, win } = await launchApp();
  await app.evaluate(({ BrowserWindow }, size) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
  }, SMALL);
  await win.setViewportSize(SMALL).catch(() => undefined);
  await record(app, win, 'http://localhost:4100/busy', 'busy', false);

  // Story: the last step can be scrolled into view.
  const steps = win.getByRole('list', { name: 'Steps' }).getByRole('button');
  expect(await steps.count()).toBeGreaterThan(40);
  await steps.last().scrollIntoViewIfNeeded();
  await expect(steps.last()).toBeInViewport();
  await win.screenshot({ path: join(SHOTS, 'small-story.png') });

  // Findings: one line each, and the last one can be reached.
  await win.getByRole('tab', { name: /Findings/ }).click();
  const rows = win.getByLabel('Findings').getByRole('button', { expanded: false });
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toBeInViewport();
  await rows.last().click();
  await expect(win.getByLabel('Findings').getByRole('button', { expanded: true })).not.toHaveCount(
    0,
  );
  await win.screenshot({ path: join(SHOTS, 'small-findings.png') });

  // Map: every step is a row, and the last one can be reached.
  await win.getByRole('tab', { name: /Map/ }).click();
  const mapRows = win.getByLabel('Flow map').getByRole('button', { name: /^Step \d+/ });
  await mapRows.last().scrollIntoViewIfNeeded();
  await expect(mapRows.last()).toBeInViewport();
  await mapRows.last().click();
  await expect(win.getByLabel('Step detail')).toBeVisible();
  await win.screenshot({ path: join(SHOTS, 'small-map.png') });
  await app.close();
});
