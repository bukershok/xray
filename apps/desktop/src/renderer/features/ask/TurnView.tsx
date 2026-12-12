import { AnswerText, type StepLinks } from './AnswerText';
import type { Turn } from './ask-store';

function TurnStatus({ turn }: { turn: Turn }) {
  if (turn.status === 'streaming') {
    return (
      <p className="ask-status ask-status-busy" aria-live="polite">
        {turn.answer ? 'Claude is writing…' : 'Claude is thinking…'}
      </p>
    );
  }
  if (!turn.note) return null;
  const tone = turn.status === 'done' ? 'ask-status' : 'ask-status ask-status-warn';
  return (
    <p className={tone} role={turn.status === 'done' ? undefined : 'alert'}>
      {turn.note}
    </p>
  );
}

/** One question and its answer. */
export function TurnView({ turn, links }: { turn: Turn; links: StepLinks }) {
  return (
    <article className="ask-turn">
      <p className="ask-question">{turn.question}</p>
      {turn.answer && (
        <div className={turn.status === 'stopped' ? 'ask-answer ask-answer-stopped' : 'ask-answer'}>
          <AnswerText text={turn.answer} links={links} />
        </div>
      )}
      <TurnStatus turn={turn} />
    </article>
  );
}
