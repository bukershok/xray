import type { Step } from '@xray/core';
import { KIND_LABEL } from './labels';
import type { PlaybackFrame } from './playback';
import type { StepSeverity } from './severity';
import { teachingCaption } from './teaching';

/** The step's main note, as the story shows it: the problem when there is one. */
function mainNote(step: Step) {
  return step.notes.find((n) => n.tone === 'bad') ?? step.notes[0];
}

/** The large caption under the map: what the current step is, in the story's own words. */
export function PlaybackCaption({
  step,
  frame,
  severity,
  teaching,
}: {
  step: Step;
  frame: PlaybackFrame;
  severity?: StepSeverity;
  teaching: boolean;
}) {
  const note = mainNote(step);
  // The same rule as the map's red rows: a step with a problem finding or a failure.
  const problem = severity === 'critical';
  const lesson = teaching ? teachingCaption(step.kind) : undefined;
  return (
    <div
      className={problem ? 'playback-caption playback-caption-problem' : 'playback-caption'}
      aria-live="polite"
    >
      <div className="playback-caption-head">
        <span className="playback-caption-n mono">Step {step.index}</span>
        <span className="playback-caption-kind">{KIND_LABEL[step.kind]}</span>
        {frame.round && (
          <span className="chip">
            round {frame.round.n} of {frame.round.total}
          </span>
        )}
        {problem && <span className="chip chip-critical">Problem</span>}
      </div>
      <p className="playback-caption-title">{step.title}</p>
      {note && <p className={`playback-caption-note playback-tone-${note.tone}`}>{note.text}</p>}
      {lesson && <p className="playback-caption-lesson">{lesson}</p>}
    </div>
  );
}
