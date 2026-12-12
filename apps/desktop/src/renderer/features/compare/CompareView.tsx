import { useState } from 'react';
import type { RecordingSummary } from '../../../shared/ipc';
import { statusMark } from '../../components/status';
import { useStore } from '../../state/store';
import { CompareBanner } from './CompareBanner';
import { CompareInsights } from './CompareInsights';
import { CompareTable } from './CompareTable';
import './compare.css';

/** A run's name, coloured by its own result: red when it has problems, green when it has none. */
function RunName({ run, side }: { run: RecordingSummary; side: 'a' | 'b' }) {
  return (
    <span className={`cmp-heading-${side}`} title={run.name}>
      <span className={statusMark(run.status)} aria-hidden="true" />
      {run.name}
      <span className="visually-hidden">
        {run.status === 'problem' ? ' (has problems)' : ' (no problems)'}
      </span>
    </span>
  );
}

function CompareHeader({ a, b }: { a: RecordingSummary; b: RecordingSummary }) {
  const { dispatch, open } = useStore();
  return (
    <header className="review-head drag">
      <div className="review-head-text no-drag">
        <p className="eyebrow">Compare</p>
        <h1 className="cmp-heading">
          <RunName run={a} side="a" />
          <span className="cmp-vs">and</span>
          <RunName run={b} side="b" />
        </h1>
      </div>
      <div className="review-actions no-drag">
        <button className="btn" onClick={() => dispatch({ type: 'picker', open: true })}>
          Change
        </button>
        <button className="btn btn-ghost" onClick={() => void open(a.id)}>
          Back to recording
        </button>
      </div>
    </header>
  );
}

function MatchedHosts({ hosts }: { hosts: { a: string; b: string }[] }) {
  if (!hosts.some((h) => h.a !== h.b)) return null;
  return (
    <p className="cmp-hosts">
      Matched sites:{' '}
      {hosts
        .filter((h) => h.a !== h.b)
        .map((h) => (
          <span key={h.a} className="mono chip">
            {h.a} = {h.b}
          </span>
        ))}
    </p>
  );
}

/** Each side takes the colour of its own result, never of its place (first or second). */
function sideTone(run: RecordingSummary): 'critical' | 'good' {
  return run.status === 'problem' ? 'critical' : 'good';
}

export function CompareView() {
  const { state } = useStore();
  const model = state.compare;
  const [activeRow, setActiveRow] = useState<number | undefined>(model?.comparison.first?.row);
  if (!model) return null;
  const { a, b, comparison, failingFirst } = model;
  const labelA = failingFirst ? 'Failing run' : 'First run';
  const labelB = failingFirst ? 'Working run' : 'Second run';

  const pick = (row: number) => {
    setActiveRow(row);
    document
      .querySelector(`[data-row="${row}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div className="compare" data-a={sideTone(a)} data-b={sideTone(b)}>
      <CompareHeader a={a} b={b} />
      <div className="review-scroll scroll">
        <CompareBanner
          first={comparison.first}
          differences={comparison.differences}
          failingFirst={failingFirst}
          problems={Number(a.status === 'problem') + Number(b.status === 'problem')}
          labelA={labelA}
          labelB={labelB}
          activeRow={activeRow}
          onPick={pick}
        />
        <MatchedHosts hosts={comparison.hosts} />
        <CompareTable
          rows={comparison.rows}
          differences={comparison.differences}
          headA={{ label: labelA, host: a.host }}
          headB={{ label: labelB, host: b.host }}
          activeRow={activeRow}
          onActivate={setActiveRow}
        />
        <CompareInsights
          insights={comparison.insights}
          rows={comparison.rows}
          labelA={labelA}
          labelB={labelB}
          onPick={pick}
        />
      </div>
    </div>
  );
}
