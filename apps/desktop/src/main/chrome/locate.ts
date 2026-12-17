import { join } from 'node:path';

/**
 * Where Google Chrome is installed, by system. Only these fixed places are tried: the path never
 * comes from the app window or from a setting.
 */
export function chromeCandidates(
  platform: NodeJS.Platform,
  env: Record<string, string | undefined>,
  home: string,
): string[] {
  if (platform === 'darwin') {
    const inApp = 'Google Chrome.app/Contents/MacOS/Google Chrome';
    return [join('/Applications', inApp), join(home, 'Applications', inApp)];
  }
  if (platform === 'win32') {
    const inFolder = join('Google', 'Chrome', 'Application', 'chrome.exe');
    return [env['PROGRAMFILES'], env['PROGRAMFILES(X86)'], env['LOCALAPPDATA']]
      .filter((folder): folder is string => !!folder)
      .map((folder) => join(folder, inFolder));
  }
  return ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/opt/google/chrome/chrome'];
}

export function findChrome(
  platform: NodeJS.Platform,
  env: Record<string, string | undefined>,
  home: string,
  exists: (path: string) => boolean,
): string | undefined {
  return chromeCandidates(platform, env, home).find(exists);
}

/**
 * True when an organization manages Chrome on this computer. Its policies then apply to the Xray
 * browser too: it can install extensions there and may collect reports. Windows keeps policies
 * in the registry, which Xray does not read, so there the answer is "not known".
 */
export function chromeIsManaged(
  platform: NodeJS.Platform,
  home: string,
  hasFiles: (folderOrFile: string) => boolean,
): boolean | undefined {
  if (platform === 'darwin') {
    const file = 'com.google.Chrome.plist';
    return (
      hasFiles(join('/Library/Managed Preferences', file)) ||
      hasFiles(join(home, 'Library/Managed Preferences', file))
    );
  }
  if (platform === 'linux') return hasFiles('/etc/opt/chrome/policies/managed');
  return undefined;
}
