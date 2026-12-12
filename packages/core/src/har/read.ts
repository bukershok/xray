import { MAX_HAR_CHARACTERS, MAX_HAR_ENTRIES, MAX_HAR_MEGABYTES } from './limits';
import { harEntrySchema, harLogSchema, type HarEntry, type HarTool } from './schema';

const BOM = '\uFEFF';
const HOW_TO_EXPORT =
  'Export it again from your browser: open the developer tools, go to the Network tab and choose "Export HAR".';

export type HarRead =
  | { ok: true; entries: HarEntry[]; invalid: number; tool: HarTool | undefined }
  | { ok: false; error: string };

function fail(error: string): HarRead {
  return { ok: false, error };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.startsWith(BOM) ? text.slice(BOM.length) : text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Reads and checks the text of a HAR file. Entries that do not fit the HAR format are left out
 * and counted; the file is refused only when it is not a HAR file at all, or is too big.
 */
export function readHar(text: string): HarRead {
  if (text.length > MAX_HAR_CHARACTERS) {
    return fail(
      `This file is too big. Xray reads HAR files up to ${MAX_HAR_MEGABYTES} MB. Record a shorter session, or export it without response content.`,
    );
  }
  const json = parseJson(text);
  if (json === undefined) {
    return fail(`This file is not a HAR file: it is not valid JSON text. ${HOW_TO_EXPORT}`);
  }
  const outer = harLogSchema.safeParse(json);
  if (!outer.success) {
    const where = outer.error.issues[0]?.path.join('.') || 'the top level';
    return fail(
      `This file is not a HAR file: "${where}" is missing or has the wrong form. ${HOW_TO_EXPORT}`,
    );
  }
  const { entries: raw, browser, creator } = outer.data.log;
  if (raw.length > MAX_HAR_ENTRIES) {
    return fail(
      `This HAR file has ${raw.length} requests. Xray reads up to ${MAX_HAR_ENTRIES}. Record a shorter session and export it again.`,
    );
  }
  const entries = raw.flatMap((e) => {
    const parsed = harEntrySchema.safeParse(e);
    return parsed.success ? [parsed.data] : [];
  });
  if (entries.length === 0) {
    return fail(`This HAR file has no requests that Xray can read. ${HOW_TO_EXPORT}`);
  }
  return {
    ok: true,
    entries,
    invalid: raw.length - entries.length,
    tool: browser ?? creator ?? undefined,
  };
}
