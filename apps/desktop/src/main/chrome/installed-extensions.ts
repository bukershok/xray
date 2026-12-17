import { join } from 'node:path';
import { z } from 'zod';
import type { InstalledExtension } from '../../shared/ipc';

/** Where Chrome says an extension came from. Its own built-in parts are not shown. */
const BUILT_IN_LOCATIONS = new Set([5, 10]);
const POLICY_LOCATIONS = new Set([7, 9]);
const MAX_LISTED = 200;

const setting = z.object({
  location: z.number().optional(),
  manifest: z
    .object({
      name: z.string(),
      version: z.string().default(''),
      description: z.string().optional(),
    })
    .optional(),
  active_permissions: z
    .object({
      api: z.array(z.unknown()).default([]),
      explicit_host: z.array(z.unknown()).default([]),
      scriptable_host: z.array(z.unknown()).default([]),
    })
    .optional(),
  incognito: z.boolean().optional(),
  disable_reasons: z.array(z.unknown()).optional(),
});
const preferences = z.object({
  extensions: z.object({ settings: z.record(z.string(), z.unknown()) }),
});

const strings = (list: unknown[]) => list.filter((v): v is string => typeof v === 'string');

function toExtension(id: string, raw: unknown): InstalledExtension | undefined {
  const parsed = setting.safeParse(raw);
  if (!parsed.success || !parsed.data.manifest) return undefined;
  const {
    location,
    manifest,
    active_permissions: active,
    incognito,
    disable_reasons,
  } = parsed.data;
  if (location !== undefined && BUILT_IN_LOCATIONS.has(location)) return undefined;
  return {
    id,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description ?? '',
    permissions: strings(active?.api ?? []),
    sites: [
      ...new Set(strings([...(active?.explicit_host ?? []), ...(active?.scriptable_host ?? [])])),
    ],
    incognito: incognito === true,
    byPolicy: location !== undefined && POLICY_LOCATIONS.has(location),
    enabled: !disable_reasons?.length,
  };
}

/**
 * Reads the list of extensions from the settings files of the Xray browser's own profile.
 * Chrome keeps them in one of two files, by system. A missing or unreadable file means none.
 */
export function readInstalledExtensions(
  profileDir: string,
  readText: (path: string) => string | undefined,
): InstalledExtension[] {
  const found = new Map<string, InstalledExtension>();
  for (const file of ['Secure Preferences', 'Preferences']) {
    const text = readText(join(profileDir, 'Default', file));
    if (!text) continue;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      continue;
    }
    const parsed = preferences.safeParse(json);
    if (!parsed.success) continue;
    for (const [id, raw] of Object.entries(parsed.data.extensions.settings)) {
      const extension = /^[a-p]{32}$/.test(id) ? toExtension(id, raw) : undefined;
      if (extension && !found.has(id)) found.set(id, extension);
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_LISTED);
}
