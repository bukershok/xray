import { describe, expect, it } from 'vitest';
import { readInstalledExtensions } from './installed-extensions';
import { chromeArgs } from './launch';
import { chromeCandidates, chromeIsManaged, findChrome } from './locate';
import { readPickedExtension } from './picked-extension';
import { turnOffBrowserSignIn } from './profile';

function memoryFiles(start: Record<string, string> = {}) {
  const files = new Map(Object.entries(start));
  return {
    files,
    readText: (path: string) => files.get(path),
    writeText: (path: string, text: string) => void files.set(path, text),
    makeFolder: () => undefined,
  };
}

describe('turnOffBrowserSignIn', () => {
  const file = '/p/Default/Preferences';

  it('writes the setting into a new profile', () => {
    const fs = memoryFiles();
    turnOffBrowserSignIn('/p', fs);
    expect(JSON.parse(fs.files.get(file)!)).toEqual({
      signin: { allowed: false, allowed_on_next_startup: false },
    });
  });

  it('keeps everything else Chrome wrote', () => {
    const fs = memoryFiles({ [file]: JSON.stringify({ a: 1, signin: { allowed: true, x: 2 } }) });
    turnOffBrowserSignIn('/p', fs);
    expect(JSON.parse(fs.files.get(file)!)).toEqual({
      a: 1,
      signin: { allowed: false, allowed_on_next_startup: false, x: 2 },
    });
  });

  it('leaves a file it cannot read as it is', () => {
    const fs = memoryFiles({ [file]: '{broken' });
    turnOffBrowserSignIn('/p', fs);
    expect(fs.files.get(file)).toBe('{broken');
  });
});

describe('readInstalledExtensions', () => {
  const id = 'a'.repeat(32);
  const settings = {
    [id]: {
      location: 7,
      incognito: true,
      manifest: { name: 'Password manager', version: '8.1', description: 'Fills logins' },
      active_permissions: {
        api: ['tabs', 5],
        explicit_host: ['<all_urls>'],
        scriptable_host: ['<all_urls>'],
      },
    },
    ['b'.repeat(32)]: { location: 5, manifest: { name: 'Chrome PDF Viewer', version: '1' } },
    'not-an-id': { location: 1, manifest: { name: 'x', version: '1' } },
  };
  const read = (path: string) =>
    path.endsWith('Secure Preferences') ? JSON.stringify({ extensions: { settings } }) : undefined;

  it("lists what the person or an organization installed, not Chrome's own parts", () => {
    expect(readInstalledExtensions('/p', read)).toEqual([
      {
        id,
        name: 'Password manager',
        version: '8.1',
        description: 'Fills logins',
        permissions: ['tabs'],
        sites: ['<all_urls>'],
        incognito: true,
        byPolicy: true,
        enabled: true,
      },
    ]);
  });

  it('answers with an empty list when the profile has no settings yet', () => {
    expect(readInstalledExtensions('/p', () => undefined)).toEqual([]);
    expect(readInstalledExtensions('/p', () => 'not json')).toEqual([]);
  });
});

describe('readPickedExtension', () => {
  it('reads name, version and what the extension asks for', () => {
    const manifest = {
      manifest_version: 3,
      name: '__MSG_appName__',
      version: '1.2',
      default_locale: 'en',
      permissions: ['cookies'],
      host_permissions: ['<all_urls>'],
      content_scripts: [{ matches: ['https://*.example.com/*'] }],
    };
    const read = (path: string) =>
      path.endsWith('manifest.json')
        ? JSON.stringify(manifest)
        : path.endsWith('/_locales/en/messages.json')
          ? JSON.stringify({ appName: { message: 'My extension' } })
          : undefined;
    expect(readPickedExtension('/x', read)).toEqual({
      extension: {
        name: 'My extension',
        version: '1.2',
        permissions: ['cookies'],
        sites: ['<all_urls>', 'https://*.example.com/*'],
      },
    });
  });

  it('explains what is wrong with a folder that is not an extension', () => {
    expect(readPickedExtension('/x', () => undefined)).toEqual({
      error: expect.stringContaining('no manifest.json'),
    });
    expect(readPickedExtension('/x', () => '{')).toEqual({
      error: expect.stringContaining('not valid JSON'),
    });
    expect(readPickedExtension('/x', () => '{"manifest_version":3}')).toEqual({
      error: expect.stringContaining('no name or version'),
    });
  });
});

describe('where Chrome is, and how it is started', () => {
  it('looks only in the fixed install places of each system', () => {
    expect(chromeCandidates('darwin', {}, '/Users/x')[0]).toBe(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    );
    expect(
      chromeCandidates('win32', { PROGRAMFILES: 'C:\\Program Files' }, 'C:\\Users\\x'),
    ).toHaveLength(1);
    expect(findChrome('linux', {}, '/home/x', (p) => p === '/usr/bin/google-chrome')).toBe(
      '/usr/bin/google-chrome',
    );
    expect(findChrome('linux', {}, '/home/x', () => false)).toBeUndefined();
  });

  it('knows a managed Chrome on Mac and Linux, and says "not known" on Windows', () => {
    expect(chromeIsManaged('darwin', '/Users/x', (p) => p.startsWith('/Library/Managed'))).toBe(
      true,
    );
    expect(chromeIsManaged('linux', '/home/x', () => false)).toBe(false);
    expect(chromeIsManaged('win32', 'C:\\Users\\x', () => true)).toBeUndefined();
  });

  it('connects over the private pipe and never opens a debugging port', () => {
    const args = chromeArgs({ executable: 'chrome', profileDir: '/p', hideAutomation: false });
    expect(args).toContain('--remote-debugging-pipe');
    expect(args).toContain('--user-data-dir=/p');
    expect(args.some((a) => a.startsWith('--remote-debugging-port'))).toBe(false);
    expect(args.some((a) => a.includes('AutomationControlled'))).toBe(false);
    expect(chromeArgs({ executable: 'chrome', profileDir: '/p', hideAutomation: true })).toContain(
      '--disable-blink-features=AutomationControlled',
    );
  });
});
