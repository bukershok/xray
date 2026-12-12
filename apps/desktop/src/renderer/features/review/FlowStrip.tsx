import { useState } from 'react';
import type { Step, Story } from '@xray/core';
import { Icon } from '../../components/Icon';
import { KIND_LABEL } from './labels';
import type { StepSeverity } from './severity';
import './flow-strip.css';

type Item = { step: Step } | { calls: Step[] };

/** Runs of two or more ordinary background calls fold into one item, so pages stand out. */
function itemsOf(steps: Step[], severities: Map<string, StepSeverity>, keep?: string): Item[] {
  const items: Item[] = [];
  let run: Step[] = [];
  const flush = () => {
    if (run.length === 1) items.push({ step: run[0]! });
    else if (run.length > 1) items.push({ calls: run });
    run = [];
  };
  for (const step of steps) {
    if (step.kind === 'call' && !severities.has(step.id) && step.id !== keep) {
      run.push(step);
      continue;
    }
    flush();
    items.push({ step });
  }
  flush();
  return items;
}

function FoldedCalls({ calls, onUnfold }: { calls: Step[]; onUnfold: () => void }) {
  const first = calls[0]!;
  return (
    <li className="strip-item">
      <button
        className="strip-fold"
        onClick={onUnfold}
        title={`Steps ${first.index} to ${calls.at(-1)!.index}: background calls`}
      >
        {calls.length} calls
      </button>
    </li>
  );
}

function StripStep({
  s,
  loop,
  hostChanged,
  severity,
  selected,
  onSelect,
}: {
  s: Step;
  loop: Story['loop'];
  hostChanged: boolean;
  severity?: StepSeverity;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const loopEnd = loop ? loop.firstIndex + loop.length - 1 : -1;
  return (
    <li className="strip-item">
      {loop && s.index === loopEnd && (
        <span
          className="strip-loop"
          title={`Steps ${loop.firstIndex} to ${loopEnd} ran ${loop.times} times`}
        >
          <Icon name="loop" size={12} />
          ran {loop.times} times
        </span>
      )}
      <span className="strip-host mono" aria-hidden={!hostChanged} title={s.host}>
        {hostChanged ? s.host : ''}
      </span>
      <button
        className={[
          'strip-dot mono',
          severity && `strip-dot-${severity}`,
          selected && 'strip-dot-on',
          s.kind === 'call' && 'strip-dot-call',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => onSelect(s.id)}
        aria-label={`Step ${s.index}: ${s.title}`}
        aria-pressed={selected}
        title={`${s.index}. ${KIND_LABEL[s.kind]}: ${s.title}`}
      >
        {s.index}
      </button>
    </li>
  );
}

interface StripProps {
  story: Story;
  severities: Map<string, StepSeverity>;
  selectedId?: string;
  onSelect: (id: string) => void;
}

function StripTrack({
  items,
  story,
  severities,
  selectedId,
  onSelect,
  onUnfold,
}: StripProps & { items: Item[]; onUnfold: () => void }) {
  let lastHost = '';
  return (
    <ol className="strip-track">
      {items.map((item) => {
        if ('calls' in item) {
          return <FoldedCalls key={item.calls[0]!.id} calls={item.calls} onUnfold={onUnfold} />;
        }
        const s = item.step;
        const hostChanged = s.host !== lastHost;
        lastHost = s.host;
        return (
          <StripStep
            key={s.id}
            s={s}
            loop={story.loop}
            hostChanged={hostChanged}
            severity={severities.get(s.id)}
            selected={s.id === selectedId}
            onSelect={onSelect}
          />
        );
      })}
    </ol>
  );
}

/** A compact line of the steps; the full list and the map are below it. */
export function FlowStrip(props: StripProps) {
  const { story, severities, selectedId } = props;
  const [unfolded, setUnfolded] = useState(false);
  const visible = story.steps.filter((s) => !s.repeatOf);
  const items = unfolded
    ? visible.map((step) => ({ step }))
    : itemsOf(visible, severities, selectedId);

  return (
    <nav className="strip scroll" aria-label="Flow">
      <StripTrack {...props} items={items} onUnfold={() => setUnfolded(true)} />
      {unfolded && (
        <button className="btn btn-sm btn-ghost strip-refold" onClick={() => setUnfolded(false)}>
          Fold calls
        </button>
      )}
    </nav>
  );
}
