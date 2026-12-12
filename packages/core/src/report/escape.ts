// Recorded text is untrusted: a host name, path or header can hold Markdown or HTML. These two
// functions are the only way recorded text enters a report.

/** Below space, and from DEL to the end of the second control block: line breaks and controls. */
const FIRST_PRINTABLE = 0x20;
const DELETE = 0x7f;
const LAST_CONTROL = 0x9f;
/** Invisible marks that can hide or reorder text, e.g. right-to-left override. */
const INVISIBLE = /[\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2069\ufeff]/;
const SPACES = /\s+/g;
/** Characters that start links, images, HTML, headings, tables, emphasis or code. */
const MARKDOWN_SPECIAL = /[\\`*_{}[\]()<>#|!~&]/g;
/** Words that renderers turn into links by themselves: addresses and emails. */
const LINK_LIKE = /:\/\/|^www\.|@/i;
const BACKTICK = /`/g;
const BACKTICK_STAND_IN = "'";
const ELLIPSIS = '…';
export const MAX_TEXT_LENGTH = 600;
export const MAX_CODE_LENGTH = 200;
const EMPTY_CODE = '(none)';

function isHidden(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code < FIRST_PRINTABLE || (code >= DELETE && code <= LAST_CONTROL) || INVISIBLE.test(ch);
}

function oneLine(value: string, max: number): string {
  const flat = Array.from(value, (ch) => (isHidden(ch) ? ' ' : ch))
    .join('')
    .replace(SPACES, ' ')
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}${ELLIPSIS}` : flat;
}

/**
 * Plain text on one line, every Markdown character escaped, so it shows as written. Words that
 * would become links by themselves (an address, www., an email) are shown as code instead.
 */
export function mdText(value: string, max = MAX_TEXT_LENGTH): string {
  return oneLine(value, max)
    .split(' ')
    .map((word) =>
      LINK_LIKE.test(word) ? mdCode(word, max) : word.replace(MARKDOWN_SPECIAL, (c) => `\\${c}`),
    )
    .join(' ');
}

/**
 * Inline code, for addresses, hosts and names. Nothing inside code is read as Markdown, and a
 * backtick, the only way out, is replaced.
 */
export function mdCode(value: string, max = MAX_CODE_LENGTH): string {
  const flat = oneLine(value, max).replace(BACKTICK, BACKTICK_STAND_IN);
  return flat ? `\`${flat}\`` : EMPTY_CODE;
}
