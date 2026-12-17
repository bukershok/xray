import { describe, expect, it } from 'vitest';
import type { XrayBrowser } from './browser';
import { recordOpenTab } from './start';
import { isWebPage, type TargetInfo } from './targets';

const target = (over: Partial<TargetInfo>): TargetInfo => ({
  targetId: 'T1',
  type: 'page',
  title: '',
  url: 'https://app.example.com/',
  ...over,
});

describe('which tabs can be recorded', () => {
  it('accepts a normal web page', () => {
    expect(isWebPage(target({}))).toBe(true);
  });

  it.each([
    [
      'an extension page',
      { url: 'chrome-extension://aaaabbbbccccddddeeeeffffgggghhhh/popup.html' },
    ],
    ['a Chrome settings page', { url: 'chrome://extensions/' }],
    ['the developer tools', { url: 'devtools://devtools/bundled/inspector.html' }],
    ['a file on this computer', { url: 'file:///etc/hosts' }],
    ['an extension background worker', { type: 'service_worker' }],
  ])('refuses %s', (_name, over) => {
    expect(isWebPage(target(over))).toBe(false);
  });
});

describe('recordOpenTab', () => {
  it('refuses a tab id that is not in the list of web tabs, and sends Chrome nothing', async () => {
    const sent: string[] = [];
    const browser = {
      webTabs: () => [target({ targetId: 'listed' })],
      client: { send: async (method: string) => void sent.push(method) },
      version: 'Chrome/1',
    } as unknown as XrayBrowser;
    const deps = { newId: () => 'id', now: () => 0, onLive: () => undefined };

    await expect(
      recordOpenTab(
        browser,
        { tabId: 'an-incognito-or-extension-tab', reload: true },
        () => [],
        deps,
      ),
    ).rejects.toThrow('no longer open');
    expect(sent).toEqual([]);
  });
});
