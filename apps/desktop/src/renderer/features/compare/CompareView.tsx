import { useState } from 'react';
import type { RecordingSummary } from '../../../shared/ipc';
import { useStore } from '../../state/store';
import { CompareBanner } from './CompareBanner';
import { CompareInsights } from './CompareInsights';
import { CompareTable } from './CompareTable';
import './compare.css';

function CompareHeader({ a, b }: { a: RecordingSummary; b: RecordingSummary }) {
  const { dispatch, open } = useStore();
  return (
    <header className="review-head drag">
      <div className="review-head-text no-drag">
        <p className="eyebrow">Compare</p>
        <h1 className="cmp-heading">
          <span className="cmp-heading-a">{a.name}</span>
          <span className="cmp-vs">and</span>
          <span className="cmp-heading-b">{b.name}</span>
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
    <div className="compare">
      <CompareHeader a={a} b={b} />
      <div className="review-scroll scroll">
        <CompareBanner
          first={comparison.first}
          differences={comparison.differences}
          failingFirst={failingFirst}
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
