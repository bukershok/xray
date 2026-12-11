import { Fragment, useState, type KeyboardEvent } from 'react';
import type { Step, Story } from '@xray/core';
import { Icon } from '../../components/Icon';
import { formatOffset, plural } from '../../format';
import type { StepSeverity } from './severity';
import './story.css';

const N_CLASS = { critical: 'story-n story-n-bad mono', warning: 'story-n story-n-warn mono' };

function StepRow({
  step,
  severity,
  selected,
  onSelect,
}: {
  step: Step;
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
        {severity === 'critical' && <span className="chip chip-critical story-chip">Problem</span>}
        {severity === 'warning' && <span className="chip chip-warning story-chip">Warning</span>}
      </button>
    </li>
  );
}

export function StoryList({
  story,
  severities,
  selectedId,
  onSelect,
}: {
  story: Story;
  severities: Map<string, StepSeverity>;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const loop = story.loop;
  const repeats = story.steps.filter((s) => s.repeatOf);
  const shown = expanded ? story.steps : story.steps.filter((s) => !s.repeatOf);
  const loopEnd = loop ? loop.firstIndex + loop.length - 1 : -1;

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = shown.findIndex((s) => s.id === selectedId);
    const next =
      shown[Math.min(shown.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (next) {
      onSelect(next.id);
      document.querySelector<HTMLButtonElement>(`[data-step="${CSS.escape(next.id)}"]`)?.focus();
    }
  }

  return (
    <ol className="story scroll" onKeyDown={onKeyDown} aria-label="Steps">
      {shown.map((s) => (
        <Fragment key={s.id}>
          <StepRow
            step={s}
            severity={severities.get(s.id)}
            selected={s.id === selectedId}
            onSelect={() => onSelect(s.id)}
          />
          {loop && !expanded && s.index === loopEnd && repeats.length > 0 && (
            <li>
              <button className="story-loop" onClick={() => setExpanded(true)}>
                <Icon name="loop" size={14} />
                <span>
                  Steps {loop.firstIndex} to {loopEnd} repeat. {plural(repeats.length, 'more step')}{' '}
                  hidden.
                </span>
                <span className="story-loop-action">Show all</span>
              </button>
            </li>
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
