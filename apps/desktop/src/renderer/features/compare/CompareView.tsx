import { useState } from 'react';
import type { AlignedRow, Difference, Step } from '@xray/core';
import { Icon } from '../../components/Icon';
import { plural } from '../../format';
import { useStore } from '../../state/store';
import './compare.css';

function Cell({ step, side }: { step?: Step; side: 'a' | 'b' }) {
  if (!step)
    return <div className={`cmp-cell cmp-cell-${side} cmp-cell-empty`}>Did not happen</div>;
  return (
    <div className={`cmp-cell cmp-cell-${side}`}>
      <span className={step.problem ? 'cmp-n cmp-n-bad mono' : 'cmp-n mono'}>{step.index}</span>
      <span className="cmp-text">
        <span className="cmp-title">{step.title}</span>
        <span className="cmp-meta mono">
          {step.method} {step.status ?? '—'} · {step.host}
        </span>
      </span>
    </div>
  );
}

function DiffLine({ d, onPick, active }: { d: Difference; onPick: () => void; active: boolean }) {
  return (
    <button className={active ? 'diff diff-on' : 'diff'} onClick={onPick}>
      <span
        className={`mark ${d.weight === 3 ? 'mark-critical' : d.weight === 2 ? 'mark-warning' : 'mark-neutral'}`}
      />
      <span className="diff-text">
        <span className="diff-label">{d.label}</span>
        <span className="diff-values mono">
          <span className="diff-a">{d.a}</span>
          <Icon name="arrowRight" size={12} />
          <span className="diff-b">{d.b}</span>
        </span>
      </span>
    </button>
  );
}

/** Differences listed beside the first one; the table below shows them all. */
const MAX_DIFFS_SHOWN = 7;

export function CompareView() {
  const { state, dispatch, open } = useStore();
  const model = state.compare;
  const [activeRow, setActiveRow] = useState<number | undefined>(model?.comparison.first?.row);
  if (!model) return null;
  const { a, b, comparison, failingFirst } = model;
  const labelA = failingFirst ? 'Failing run' : 'First run';
  const labelB = failingFirst ? 'Working run' : 'Second run';
  const first = comparison.first;
  const diffsByRow = new Map<number, Difference[]>();
  for (const d of comparison.differences)
    diffsByRow.set(d.row, [...(diffsByRow.get(d.row) ?? []), d]);

  const pick = (row: number) => {
    setActiveRow(row);
    document
      .querySelector(`[data-row="${row}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div className="compare">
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

      <div className="review-scroll scroll">
        <section
          className={first ? 'cmp-banner cmp-banner-critical' : 'cmp-banner cmp-banner-good'}
          aria-label="First difference"
        >
          <div className="cmp-banner-main">
            <p className="cmp-banner-eyebrow">
              <span className={first ? 'mark mark-critical' : 'mark mark-good'} />
              {first ? 'First difference that matters' : 'Result'}
            </p>
            <h2 className="cmp-banner-title">
              {first ? first.label : 'Both runs follow the same steps with the same settings.'}
            </h2>
            {first && (
              <div className="first-values">
                <div className="first-side first-a">
                  <span className="eyebrow">{labelA}</span>
                  <span className="mono first-value">{first.a}</span>
                </div>
                <Icon name="arrowRight" size={18} />
                <div className="first-side first-b">
                  <span className="eyebrow">{labelB}</span>
                  <span className="mono first-value">{first.b}</span>
                </div>
              </div>
            )}
            <p className="cmp-banner-body">
              {first && failingFirst
                ? 'Change the failing run to match the working one here first. Later differences are often caused by this one.'
                : first
                  ? 'This is the earliest place where the two runs differ in a way that matters.'
                  : 'If one run still fails, the cause is likely on the server, not in what the browser sent.'}
            </p>
          </div>
          {comparison.differences.length > 0 && (
            <div className="cmp-banner-side">
              <p className="eyebrow">
                {comparison.differences.length > MAX_DIFFS_SHOWN
                  ? `The ${MAX_DIFFS_SHOWN} most important of ${comparison.differences.length} differences`
                  : `${plural(comparison.differences.length, 'difference')}, most important first`}
              </p>
              <div className="diff-list">
                {comparison.differences.slice(0, MAX_DIFFS_SHOWN).map((d) => (
                  <DiffLine
                    key={d.id}
                    d={d}
                    active={activeRow === d.row}
                    onPick={() => pick(d.row)}
                  />
                ))}
              </div>
            </div>
          )}
        </section>

        {comparison.hosts.some((h) => h.a !== h.b) && (
          <p className="cmp-hosts">
            Matched sites:{' '}
            {comparison.hosts
              .filter((h) => h.a !== h.b)
              .map((h) => (
                <span key={h.a} className="mono chip">
                  {h.a} = {h.b}
                </span>
              ))}
          </p>
        )}

        <section className="cmp-table" aria-label="Steps side by side">
          <div className="cmp-row cmp-row-head">
            <div className="cmp-cell cmp-cell-a eyebrow">
              {labelA} · {a.host}
            </div>
            <div className="cmp-gutter" />
            <div className="cmp-cell cmp-cell-b eyebrow">
              {labelB} · {b.host}
            </div>
          </div>
          {comparison.rows.map((row: AlignedRow, i) => {
            const diffs = diffsByRow.get(i) ?? [];
            return (
              <div
                key={i}
                data-row={i}
                className={[
                  'cmp-row',
                  row.differs && 'cmp-row-diff',
                  activeRow === i && 'cmp-row-on',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => diffs.length && setActiveRow(i)}
              >
                <Cell step={row.a} side="a" />
                <div className="cmp-gutter">
                  {row.differs ? (
                    <span className="cmp-ne">≠</span>
                  ) : (
                    <span className="cmp-eq">=</span>
                  )}
                </div>
                <Cell step={row.b} side="b" />
                {diffs.length > 0 && (
                  <div className="cmp-diffs">
                    {diffs.map((d) => (
                      <span key={d.id} className="cmp-diff-chip">
                        <span
                          className={`mark ${d.weight === 3 ? 'mark-critical' : d.weight === 2 ? 'mark-warning' : 'mark-neutral'}`}
                        />
                        {d.label}: <b className="mono">{d.a}</b> vs <b className="mono">{d.b}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
