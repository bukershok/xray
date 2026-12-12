/** How well a search matches a text; higher is better. */
const WHOLE_START = 4;
const WHOLE_WORD = 3;
const WORD_STARTS = 2;
const IN_ORDER = 1;

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function inOrder(query: string, text: string): boolean {
  let at = 0;
  for (const ch of text) if (ch === query[at]) at++;
  return at === query.length;
}

/**
 * Scores `text` for a search: the text starts with it, contains it at a word start, every
 * searched word starts a word ("sec cl" finds "Security: Session clock"), or its letters appear in
 * order. Null when none of these hold. An empty search matches everything equally.
 */
export function matchScore(query: string, text: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const t = text.toLowerCase();
  if (t.startsWith(q)) return WHOLE_START;
  const words = wordsOf(t);
  if (words.some((w) => w.startsWith(q)) || t.includes(` ${q}`)) return WHOLE_WORD;
  const searched = wordsOf(q);
  if (searched.length && searched.every((s) => words.some((w) => w.startsWith(s)))) {
    return WORD_STARTS;
  }
  return inOrder(q.replace(/\s+/g, ''), t) ? IN_ORDER : null;
}
