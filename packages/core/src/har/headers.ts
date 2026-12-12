import type { HarNameValue } from './schema';

/** How repeated headers are joined. Set-Cookie lines stay apart, as masking and parsing expect. */
const JOINERS = new Map([
  ['set-cookie', '\n'],
  ['cookie', '; '],
]);
const DEFAULT_JOINER = ', ';

/** A HAR header list as the model's record: names lower case, repeated headers joined. */
export function headerRecord(list: readonly HarNameValue[]): Record<string, string> {
  const out = new Map<string, string>();
  for (const { name, value } of list) {
    const key = name.toLowerCase();
    const previous = out.get(key);
    out.set(
      key,
      previous === undefined ? value : `${previous}${JOINERS.get(key) ?? DEFAULT_JOINER}${value}`,
    );
  }
  // fromEntries defines own properties, so a header named __proto__ stays a plain header.
  return Object.fromEntries(out);
}
