import { useMemo } from 'react';
import { answerBlocks, type Inline } from './answer-format';

/** How "Step N" in an answer opens that step, like the links in the other tabs. */
export interface StepLinks {
  stepId: (n: number) => string | undefined;
  onShow: (id: string) => void;
}

function InlineView({ part, links }: { part: Inline; links: StepLinks }) {
  switch (part.kind) {
    case 'text':
      return <>{part.text}</>;
    case 'code':
      return <code className="ask-code">{part.text}</code>;
    case 'bold':
      return (
        <strong>
          <InlineList parts={part.parts} links={links} />
        </strong>
      );
    case 'step': {
      const id = links.stepId(part.n);
      if (!id) return <>{part.text}</>;
      return (
        <button type="button" className="ask-step" onClick={() => links.onShow(id)}>
          {part.text}
        </button>
      );
    }
  }
}

function InlineList({ parts, links }: { parts: Inline[]; links: StepLinks }) {
  return (
    <>
      {parts.map((part, i) => (
        <InlineView key={i} part={part} links={links} />
      ))}
    </>
  );
}

/** Claude's answer as plain text, with bold, code, lists and step links. Never as HTML. */
export function AnswerText({ text, links }: { text: string; links: StepLinks }) {
  const blocks = useMemo(() => answerBlocks(text), [text]);
  return (
    <div className="ask-answer-text">
      {blocks.map((block, i) => {
        if (block.kind === 'paragraph') {
          return (
            <p key={i} className="ask-para">
              <InlineList parts={block.parts} links={links} />
            </p>
          );
        }
        const items = block.items.map((item, j) => (
          <li key={j}>
            <InlineList parts={item} links={links} />
          </li>
        ));
        return block.start === undefined ? (
          <ul key={i} className="ask-list">
            {items}
          </ul>
        ) : (
          <ol key={i} className="ask-list" start={block.start}>
            {items}
          </ol>
        );
      })}
    </div>
  );
}
