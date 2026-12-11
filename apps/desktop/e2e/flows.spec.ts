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

// Every lab flow draws a review with the expected headline, and no screen fails.
const FLOWS: Array<{ name: string; url: string; signIn: boolean; expect: RegExp }> = [
  { name: 'bad-saml', url: 'http://localhost:4102/dashboard', signIn: true, expect: /SAML/i },
  { name: 'cors', url: 'http://localhost:4100/cors-demo', signIn: false, expect: /CORS/i },
  { name: 'expired', url: 'http://localhost:4100/expired-demo', signIn: false, expect: /expired/i },
  {
    name: 'token-url',
    url: 'http://localhost:4100/token-url-demo',
    signIn: false,
    expect: /address|URL/i,
  },
  {
    name: 'storage',
    url: 'http://localhost:4100/storage-demo',
    signIn: false,
    expect: /cookie|storage|token/i,
  },
  { name: 'broken', url: 'http://localhost:4100/broken', signIn: false, expect: /500|error/i },
  {
    name: 'two-hosts',
    url: 'http://app.localhost:4103/portal-broken',
    signIn: false,
    expect: /loop|cookie/i,
  },
];

test('every lab flow is explained', async () => {
  test.setTimeout(240_000);
  const { app, win } = await launchApp();
  for (const flow of FLOWS) {
    await record(app, win, flow.url, flow.name, flow.signIn);
    await expect(win.getByRole('alert')).toHaveCount(0);
    await expect(win.getByRole('region', { name: 'Diagnosis' }), flow.name).toContainText(
      flow.expect,
    );
    await win.screenshot({ path: join(SHOTS, `flow-${flow.name}.png`) });
    await win.getByRole('tab', { name: /Map/ }).click();
    await expect(win.getByLabel('Flow map')).toBeVisible();
    await win.screenshot({ path: join(SHOTS, `map-${flow.name}.png`) });
    for (const [tab, page] of [
      ['Sign-in', 'Sign-in'],
      ['APIs', 'APIs'],
      ['Security', 'Security'],
      ['Tech', 'Technologies'],
    ] as const) {
      await win.getByRole('tab', { name: new RegExp(`^${tab}`) }).click();
      await expect(win.getByLabel(page, { exact: true })).toBeVisible();
      await expect(win.getByRole('alert')).toHaveCount(0);
      await win.screenshot({ path: join(SHOTS, `${tab.toLowerCase()}-${flow.name}.png`) });
    }
    await win.getByRole('tab', { name: /Findings/ }).click();
    await expect(win.getByRole('alert')).toHaveCount(0);
    await win.getByRole('tab', { name: /Requests/ }).click();
    await expect(win.getByRole('alert')).toHaveCount(0);
  }
  await app.close();
});
