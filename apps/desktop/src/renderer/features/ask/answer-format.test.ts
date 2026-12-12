import { describe, expect, it } from 'vitest';
import { answerBlocks, inlineParts } from './answer-format';

describe('inlineParts', () => {
  it('finds bold, code and step references', () => {
    expect(inlineParts('**Step 6** fails: `sid` is not sent in step 7.')).toEqual([
      { kind: 'bold', parts: [{ kind: 'step', n: 6, text: 'Step 6' }] },
      { kind: 'text', text: ' fails: ' },
      { kind: 'code', text: 'sid' },
      { kind: 'text', text: ' is not sent in ' },
      { kind: 'step', n: 7, text: 'step 7' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('keeps HTML and links as plain text', () => {
    const text = '<img src=x onerror=alert(1)> [click](https://evil.test)';
    expect(inlineParts(text)).toEqual([{ kind: 'text', text }]);
  });
});

describe('answerBlocks', () => {
  it('splits paragraphs and lists, and keeps list numbers', () => {
    const blocks = answerBlocks('Why:\nthe cookie.\n\n1. First\n\n2. Second\n- a\n- b\nDone.');
    expect(
      blocks.map((b) => (b.kind === 'list' ? `list:${b.start ?? '-'}:${b.items.length}` : 'p')),
    ).toEqual(['p', 'list:1:2', 'list:-:2', 'p']);
  });
});
