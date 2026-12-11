import type { AlignedRow, Difference, Step } from '@xray/core';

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

function DiffChips({ diffs }: { diffs: Difference[] }) {
  return (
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
  );
}

function CompareRow({
  row,
  i,
  diffs,
  active,
  onActivate,
}: {
  row: AlignedRow;
  i: number;
  diffs: Difference[];
  active: boolean;
  onActivate: (row: number) => void;
}) {
  return (
    <div
      data-row={i}
      className={['cmp-row', row.differs && 'cmp-row-diff', active && 'cmp-row-on']
        .filter(Boolean)
        .join(' ')}
      onClick={() => diffs.length && onActivate(i)}
    >
      <Cell step={row.a} side="a" />
      <div className="cmp-gutter">
        {row.differs ? <span className="cmp-ne">≠</span> : <span className="cmp-eq">=</span>}
      </div>
      <Cell step={row.b} side="b" />
      {diffs.length > 0 && <DiffChips diffs={diffs} />}
    </div>
  );
}

interface SideHead {
  label: string;
  host: string;
}

/** Both runs, step by step, lined up side by side. */
export function CompareTable({
  rows,
  differences,
  headA,
  headB,
  activeRow,
  onActivate,
}: {
  rows: AlignedRow[];
  differences: Difference[];
  headA: SideHead;
  headB: SideHead;
  activeRow?: number;
  onActivate: (row: number) => void;
}) {
  const diffsByRow = new Map<number, Difference[]>();
  for (const d of differences) diffsByRow.set(d.row, [...(diffsByRow.get(d.row) ?? []), d]);
  return (
    <section className="cmp-table" aria-label="Steps side by side">
      <div className="cmp-row cmp-row-head">
        <div className="cmp-cell cmp-cell-a eyebrow">
          {headA.label} · {headA.host}
        </div>
        <div className="cmp-gutter" />
        <div className="cmp-cell cmp-cell-b eyebrow">
          {headB.label} · {headB.host}
        </div>
      </div>
      {rows.map((row: AlignedRow, i) => (
        <CompareRow
          key={i}
          row={row}
          i={i}
          diffs={diffsByRow.get(i) ?? []}
          active={activeRow === i}
          onActivate={onActivate}
        />
      ))}
    </section>
  );
}
