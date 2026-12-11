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

/** A compact line of the steps; the full list and the map are below it. */
export function FlowStrip({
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
  const [unfolded, setUnfolded] = useState(false);
  const visible = story.steps.filter((s) => !s.repeatOf);
  const items = unfolded
    ? visible.map((step) => ({ step }))
    : itemsOf(visible, severities, selectedId);
  const loop = story.loop;
  const loopEnd = loop ? loop.firstIndex + loop.length - 1 : -1;
  let lastHost = '';

  return (
    <nav className="strip scroll" aria-label="Flow">
      <ol className="strip-track">
        {items.map((item) => {
          if ('calls' in item) {
            const first = item.calls[0]!;
            return (
              <li key={first.id} className="strip-item">
                <button
                  className="strip-fold"
                  onClick={() => setUnfolded(true)}
                  title={`Steps ${first.index} to ${item.calls.at(-1)!.index}: background calls`}
                >
                  {item.calls.length} calls
                </button>
              </li>
            );
          }
          const s = item.step;
          const hostChanged = s.host !== lastHost;
          lastHost = s.host;
          const severity = severities.get(s.id);
          return (
            <li key={s.id} className="strip-item">
              {loop && s.index === loopEnd && (
                <span
                  className="strip-loop"
                  title={`Steps ${loop.firstIndex} to ${loopEnd} ran ${loop.times} times`}
                >
                  <Icon name="loop" size={12} />
                  ran {loop.times} times
                </span>
              )}
              <span className="strip-host mono" aria-hidden={!hostChanged}>
                {hostChanged ? s.host : ''}
              </span>
              <button
                className={[
                  'strip-dot mono',
                  severity && `strip-dot-${severity}`,
                  s.id === selectedId && 'strip-dot-on',
                  s.kind === 'call' && 'strip-dot-call',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => onSelect(s.id)}
                aria-label={`Step ${s.index}: ${s.title}`}
                aria-pressed={s.id === selectedId}
                title={`${s.index}. ${KIND_LABEL[s.kind]}: ${s.title}`}
              >
                {s.index}
              </button>
            </li>
          );
        })}
      </ol>
      {unfolded && (
        <button className="btn btn-sm btn-ghost strip-refold" onClick={() => setUnfolded(false)}>
          Fold calls
        </button>
      )}
    </nav>
  );
}
