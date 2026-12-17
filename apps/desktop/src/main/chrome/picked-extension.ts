import { join } from 'node:path';
import { z } from 'zod';
import type { PickedExtension } from '../../shared/ipc';

const manifestSchema = z.object({
  manifest_version: z.number(),
  name: z.string().min(1).max(200),
  version: z.string().min(1).max(100),
  default_locale: z
    .string()
    .regex(/^[A-Za-z_]{2,10}$/)
    .optional(),
  permissions: z.array(z.unknown()).default([]),
  host_permissions: z.array(z.unknown()).default([]),
  content_scripts: z.array(z.object({ matches: z.array(z.unknown()).default([]) })).default([]),
});
const messagesSchema = z.record(z.string(), z.object({ message: z.string() }));

const strings = (list: unknown[]) => list.filter((v): v is string => typeof v === 'string');

/** A name like __MSG_appName__ is a pointer into the extension's own translations. */
function translated(name: string, folder: string, locale: string | undefined, read: Reader) {
  const key = /^__MSG_(\w+)__$/.exec(name)?.[1];
  if (!key || !locale) return name;
  try {
    const text = read(join(folder, '_locales', locale, 'messages.json'));
    const messages = messagesSchema.safeParse(JSON.parse(text ?? ''));
    const found = messages.success
      ? Object.entries(messages.data).find(([k]) => k.toLowerCase() === key.toLowerCase())
      : undefined;
    return found?.[1].message.slice(0, 200) || name;
  } catch {
    return name;
  }
}

type Reader = (path: string) => string | undefined;

/** Reads the manifest of an unpacked extension, or says in plain words why it cannot be used. */
export function readPickedExtension(
  folder: string,
  read: Reader,
): { extension: PickedExtension } | { error: string } {
  const text = read(join(folder, 'manifest.json'));
  if (!text) {
    return {
      error:
        'That folder has no manifest.json file. Choose the folder that holds the extension itself.',
    };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: 'The manifest.json file in that folder is not valid JSON.' };
  }
  const parsed = manifestSchema.safeParse(json);
  if (!parsed.success) {
    return { error: 'The manifest.json file in that folder has no name or version.' };
  }
  const m = parsed.data;
  const scripted = m.content_scripts.flatMap((s) => strings(s.matches));
  return {
    extension: {
      name: translated(m.name, folder, m.default_locale, read),
      version: m.version,
      permissions: strings(m.permissions).filter((p) => !p.includes('/')),
      sites: [
        ...new Set([
          ...strings(m.host_permissions),
          ...strings(m.permissions).filter((p) => p.includes('/')),
          ...scripted,
        ]),
      ],
    },
  };
}
