import { Fragment, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Step, Story } from '@xray/core';
import { Icon } from '../../components/Icon';
import { formatOffset, plural } from '../../format';
import type { StepSeverity } from './severity';
import './story.css';

const N_CLASS = { critical: 'story-n story-n-bad mono', warning: 'story-n story-n-warn mono' };

function StepRow({
  step,
  severity,
  mark,
  selected,
  onSelect,
}: {
  step: Step;
  mark?: ReactNode;
  severity?: StepSeverity;
  selected: boolean;
  onSelect: () => void;
}) {
  const bad = step.notes.find((n) => n.tone === 'bad');
  return (
    <li>
      <button
        className={['story-row', selected && 'story-row-on', step.repeatOf && 'story-row-repeat']
          .filter(Boolean)
          .join(' ')}
        onClick={onSelect}
        aria-current={selected}
        data-step={step.id}
      >
        <span className={severity ? N_CLASS[severity] : 'story-n mono'}>{step.index}</span>
        <span className="story-main">
          <span className="story-title">{step.title}</span>
          {bad && (
            <span className={severity === 'warning' ? 'story-warn' : 'story-bad'}>{bad.text}</span>
          )}
          <span className="story-meta mono">
            {step.method} {step.status ?? '—'} · {formatOffset(step.at)}
          </span>
        </span>
        {mark}
        {severity === 'critical' && <span className="chip chip-critical story-chip">Problem</span>}
        {severity === 'warning' && <span className="chip chip-warning story-chip">Warning</span>}
      </button>
    </li>
  );
}

function LoopFold({
  loop,
  hidden,
  onShow,
}: {
  loop: NonNullable<Story['loop']>;
  hidden: number;
  onShow: () => void;
}) {
  const loopEnd = loop.firstIndex + loop.length - 1;
  return (
    <li>
      <button className="story-loop" onClick={onShow}>
        <Icon name="loop" size={14} />
        <span>
          Steps {loop.firstIndex} to {loopEnd} repeat. {plural(hidden, 'more step')} hidden.
        </span>
        <span className="story-loop-action">Show all</span>
      </button>
    </li>
  );
}

/** Up and down arrows move the selection through the shown steps. */
function arrowKeyHandler(
  shown: Step[],
  selectedId: string | undefined,
  onSelect: (id: string) => void,
) {
  return function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = shown.findIndex((s) => s.id === selectedId);
    const next =
      shown[Math.min(shown.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (next) {
      onSelect(next.id);
      document.querySelector<HTMLButtonElement>(`[data-step="${CSS.escape(next.id)}"]`)?.focus();
    }
  };
}

export function StoryList({
  story,
  severities,
  marks,
  selectedId,
  onSelect,
}: {
  story: Story;
  severities: Map<string, StepSeverity>;
  /** Extra marks by step, for example "Extension?". */
  marks?: Map<string, ReactNode>;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const loop = story.loop;
  const repeats = story.steps.filter((s) => s.repeatOf);
  const shown = expanded ? story.steps : story.steps.filter((s) => !s.repeatOf);
  const loopEnd = loop ? loop.firstIndex + loop.length - 1 : -1;
  const onKeyDown = arrowKeyHandler(shown, selectedId, onSelect);

  return (
    <ol className="story scroll" onKeyDown={onKeyDown} aria-label="Steps">
      {shown.map((s) => (
        <Fragment key={s.id}>
          <StepRow
            step={s}
            severity={severities.get(s.id)}
            mark={marks?.get(s.id)}
            selected={s.id === selectedId}
            onSelect={() => onSelect(s.id)}
          />
          {loop && !expanded && s.index === loopEnd && repeats.length > 0 && (
            <LoopFold loop={loop} hidden={repeats.length} onShow={() => setExpanded(true)} />
          )}
        </Fragment>
      ))}
      {expanded && repeats.length > 0 && (
        <li>
          <button className="story-loop" onClick={() => setExpanded(false)}>
            <Icon name="loop" size={14} />
            <span>Hide repeated steps</span>
          </button>
        </li>
      )}
    </ol>
  );
}
