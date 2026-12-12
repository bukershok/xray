// Claude's answer is untrusted text. It is never read as HTML or Markdown: only this small set of
// marks is turned into React elements, and everything else is shown exactly as written.

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'step'; n: number; text: string }
  | { kind: 'bold'; parts: Inline[] };

export type Block =
  | { kind: 'paragraph'; parts: Inline[] }
  | {
      kind: 'list';
      /** First number of a numbered list; none for bullets. */ start?: number;
      items: Inline[][];
    };

const BOLD_OR_CODE = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
const STEP = /\b[Ss]tep (\d+)\b/g;
const ORDERED_ITEM = /^\s*(\d+)[.)]\s+(.*)$/;
const BULLET_ITEM = /^\s*[-*•]\s+(.*)$/;

/** Plain text with every "Step N" made into a link part. */
function withSteps(text: string): Inline[] {
  const parts: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(STEP)) {
    if (m.index > at) parts.push({ kind: 'text', text: text.slice(at, m.index) });
    parts.push({ kind: 'step', n: Number(m[1]), text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) });
  return parts;
}

export function inlineParts(text: string): Inline[] {
  const parts: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(BOLD_OR_CODE)) {
    parts.push(...withSteps(text.slice(at, m.index)));
    if (m[1] !== undefined) parts.push({ kind: 'bold', parts: withSteps(m[1]) });
    else parts.push({ kind: 'code', text: m[2] ?? '' });
    at = m.index + m[0].length;
  }
  parts.push(...withSteps(text.slice(at)));
  return parts;
}

function listItem(line: string): { start?: number; text: string } | undefined {
  const ordered = ORDERED_ITEM.exec(line);
  if (ordered) return { start: Number(ordered[1]), text: ordered[2] ?? '' };
  const bullet = BULLET_ITEM.exec(line);
  return bullet ? { text: bullet[1] ?? '' } : undefined;
}

/**
 * Splits an answer into paragraphs and lists. A blank line ends a paragraph; a list goes on
 * across blank lines until a line of plain text.
 */
export function answerBlocks(answer: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let inList = false;
  const endParagraph = () => {
    if (paragraph.length)
      blocks.push({ kind: 'paragraph', parts: inlineParts(paragraph.join('\n')) });
    paragraph = [];
  };
  for (const line of answer.split('\n')) {
    const item = listItem(line);
    if (item) {
      endParagraph();
      const last = blocks.at(-1);
      const ordered = item.start !== undefined;
      if (inList && last?.kind === 'list' && (last.start !== undefined) === ordered) {
        last.items.push(inlineParts(item.text));
      } else blocks.push({ kind: 'list', start: item.start, items: [inlineParts(item.text)] });
      inList = true;
    } else if (line.trim() === '') endParagraph();
    else {
      inList = false;
      paragraph.push(line);
    }
  }
  endParagraph();
  return blocks;
}
