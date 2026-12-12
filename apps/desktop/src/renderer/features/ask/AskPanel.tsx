import { useEffect, useMemo } from 'react';
import type { ReviewModel } from '../../../shared/ipc';
import { Icon } from '../../components/Icon';
import type { StepLinks } from './AnswerText';
import { askClaude, loadSettings, openSettings, stopAnswer, useAskState } from './ask-store';
import { AskInput } from './AskInput';
import { ContextNotice } from './ContextNotice';
import { TurnView } from './TurnView';
import './ask.css';

const SUGGESTIONS = [
  'Why did this fail?',
  'Explain the sign-in step by step',
  'Is anything here a security risk?',
  'What should I tell the backend team?',
];

function NoKey() {
  return (
    <div className="ask-empty">
      <h2 className="ask-title">Ask Claude about this recording</h2>
      <p className="ask-lead">
        Claude can explain what happened, step by step, in plain words. Xray uses your own Anthropic
        API key, which you add once. The key is saved in your system keychain.
      </p>
      <p className="ask-lead">
        Xray sends only a masked copy: no passwords, cookie values or tokens.
      </p>
      <button type="button" className="btn btn-primary" onClick={openSettings}>
        Add your API key
      </button>
    </div>
  );
}

function Suggestions({ disabled, onAsk }: { disabled: boolean; onAsk: (q: string) => void }) {
  return (
    <div className="ask-suggestions" aria-label="Suggested questions">
      {SUGGESTIONS.map((q) => (
        <button
          key={q}
          type="button"
          className="btn btn-sm"
          disabled={disabled}
          onClick={() => onAsk(q)}
        >
          {q}
          <Icon name="arrowRight" size={12} />
        </button>
      ))}
    </div>
  );
}

/** The Ask tab: questions about the open recording, answered by Claude. */
export function AskPanel({
  review,
  onShowStep,
}: {
  review: ReviewModel;
  onShowStep: (id: string) => void;
}) {
  const { settings, settingsError, conversations, busy } = useAskState();
  const recordingId = review.summary.id;
  const turns = conversations[recordingId] ?? [];
  const links = useMemo<StepLinks>(() => {
    const ids = new Map(review.analysis.story.steps.map((s) => [s.index, s.id]));
    return { stepId: (n) => ids.get(n), onShow: onShowStep };
  }, [review, onShowStep]);

  useEffect(() => {
    if (!settings) void loadSettings();
  }, [settings]);

  if (settingsError) return <p className="ask-error">{settingsError}</p>;
  if (!settings) return <p className="empty-text">Loading…</p>;
  if (!settings.hasKey && turns.length === 0) return <NoKey />;

  const ask = (q: string) => void askClaude(recordingId, q);
  return (
    <section className="ask" aria-label="Ask Claude">
      <ContextNotice recordingId={recordingId} asked={turns.length > 0} />
      {turns.length === 0 && <Suggestions disabled={busy !== undefined} onAsk={ask} />}
      <div className="ask-turns">
        {turns.map((t) => (
          <TurnView key={t.id} turn={t} links={links} />
        ))}
      </div>
      <AskInput
        busy={busy !== undefined}
        answering={busy === recordingId}
        onAsk={ask}
        onStop={stopAnswer}
      />
    </section>
  );
}
