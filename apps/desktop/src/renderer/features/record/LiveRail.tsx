import { useEffect, useRef } from 'react';
import type { Step } from '@xray/core';
import type { LiveState } from '../../../shared/ipc';
import { Icon } from '../../components/Icon';
import { formatDuration, plural } from '../../format';

/** Newest blocked addresses shown under the live story. */
const MAX_BLOCKED_SHOWN = 4;

function LiveStats({ steps, startedAt }: { steps: Step[]; startedAt: number }) {
  const problems = steps.filter((s) => s.problem).length;
  return (
    <div className="live-stats">
      <div className="stat">
        <span className="stat-n mono">{steps.length}</span>
        <span className="stat-l">steps</span>
      </div>
      <div className={problems ? 'stat stat-bad' : 'stat'}>
        <span className="stat-n mono">{problems}</span>
        <span className="stat-l">{problems === 1 ? 'problem' : 'problems'}</span>
      </div>
      <div className="stat">
        <span className="stat-n mono">
          {formatDuration(Date.now() - startedAt).replace(' s', 's')}
        </span>
        <span className="stat-l">elapsed</span>
      </div>
    </div>
  );
}

function LiveStep({ s }: { s: Step }) {
  return (
    <li className="live-step fade-in">
      <span className={`live-n mono ${s.problem ? 'live-n-bad' : ''}`}>{s.index}</span>
      <span className="live-text">
        <span className="live-step-title">{s.title}</span>
        {s.notes
          .filter((n) => n.tone === 'bad')
          .slice(0, 1)
          .map((n) => (
            <span key={n.text} className="live-note">
              {n.text}
            </span>
          ))}
      </span>
    </li>
  );
}

function LiveSteps({ steps, total }: { steps: Step[]; total: number }) {
  const stepsEnd = useRef<HTMLLIElement>(null);

  useEffect(() => {
    stepsEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [total]);

  return (
    <ol className="live-steps scroll">
      {steps.length === 0 && <li className="live-empty">Steps appear here as the page loads.</li>}
      {steps.map((s) => (
        <LiveStep key={s.id} s={s} />
      ))}
      {total > steps.length && (
        <li className="live-loop">
          <Icon name="loop" size={14} />
          {plural(total - steps.length, 'step')} repeated, so the page may be in a loop.
        </li>
      )}
      <li ref={stepsEnd} aria-hidden="true" />
    </ol>
  );
}

/** The story so far, shown beside the recorded browser. */
export function LiveRail({ live }: { live: LiveState }) {
  const steps = live.steps.filter((s) => !s.repeatOf);
  return (
    <aside className="live-rail" aria-label="Live story">
      <div className="live-head">
        <h2 className="live-title">Live story</h2>
        <span className="live-count mono">{plural(live.requestCount, 'request')}</span>
      </div>
      <LiveStats steps={steps} startedAt={live.startedAt} />
      <LiveSteps steps={steps} total={live.steps.length} />
      {live.blocked.length > 0 && (
        <div className="blocked">
          <p className="eyebrow">Blocked by Xray</p>
          {[...new Set(live.blocked)].slice(-MAX_BLOCKED_SHOWN).map((b) => (
            <p key={b} className="blocked-item">
              {b}
            </p>
          ))}
        </div>
      )}
      <p className="live-tip">Reproduce the problem, then press Stop and review.</p>
    </aside>
  );
}
