import { join } from 'node:path';

export interface ProfileFiles {
  readText(path: string): string | undefined;
  writeText(path: string, text: string): void;
  makeFolder(path: string): void;
}

/**
 * Turns off "Sign in to Chrome" in the Xray browser's profile before Chrome starts. Signing in
 * to the browser itself would sync an everyday account (bookmarks, passwords, history) into the
 * recording browser. Signing in to websites, Google included, still works.
 * Chrome must not be running: it would write its own copy of the file over this one.
 */
export function turnOffBrowserSignIn(profileDir: string, files: ProfileFiles): void {
  const folder = join(profileDir, 'Default');
  const file = join(folder, 'Preferences');
  let preferences: Record<string, unknown> = {};
  const text = files.readText(file);
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      // A file Xray cannot read is left alone: better no change than a damaged profile.
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      preferences = parsed as Record<string, unknown>;
    } catch {
      return;
    }
  }
  const before = preferences['signin'];
  const signin = before && typeof before === 'object' && !Array.isArray(before) ? before : {};
  preferences['signin'] = { ...signin, allowed: false, allowed_on_next_startup: false };
  files.makeFolder(folder);
  files.writeText(file, JSON.stringify(preferences));
}
