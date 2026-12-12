import { useState, type KeyboardEvent } from 'react';
import { MAX_QUESTION_LENGTH } from '../../../shared/channels';
import { Icon } from '../../components/Icon';

function StopButton({ onStop }: { onStop: () => void }) {
  return (
    <button type="button" className="btn" onClick={onStop}>
      <Icon name="stop" size={14} />
      Stop
    </button>
  );
}

function useQuestion(busy: boolean, onAsk: (question: string) => void) {
  const [question, setQuestion] = useState('');
  const send = () => {
    const q = question.trim();
    if (!q || busy) return;
    onAsk(q);
    setQuestion('');
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  return { question, setQuestion, send, onKey };
}

/** The question box. Enter asks; Shift+Enter starts a new line. */
export function AskInput({
  busy,
  answering,
  onAsk,
  onStop,
}: {
  /** Some question is being answered, maybe for another recording. */
  busy: boolean;
  /** This recording's question is being answered: show Stop. */
  answering: boolean;
  onAsk: (question: string) => void;
  onStop: () => void;
}) {
  const { question, setQuestion, send, onKey } = useQuestion(busy, onAsk);
  return (
    <div className="ask-input">
      <label className="visually-hidden" htmlFor="ask-question">
        Your question about this recording
      </label>
      <textarea
        id="ask-question"
        className="ask-textarea"
        placeholder="Ask about this recording"
        rows={2}
        maxLength={MAX_QUESTION_LENGTH}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={onKey}
      />
      {answering ? (
        <StopButton onStop={onStop} />
      ) : (
        <button
          type="button"
          className="btn btn-primary"
          onClick={send}
          disabled={busy || !question.trim()}
        >
          Ask
        </button>
      )}
    </div>
  );
}
