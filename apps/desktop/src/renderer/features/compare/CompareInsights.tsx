import type { AlignedRow, InsightDifference, InsightGroup } from '@xray/core';
import { plural } from '../../format';
import { weightMark } from './marks';
import './insights-diff.css';

const GROUPS: Array<{ id: InsightGroup; title: string }> = [
  { id: 'sign-in', title: 'Sign-in' },
  { id: 'cookies', title: 'Cookies' },
  { id: 'security', title: 'Security' },
  { id: 'apis', title: 'APIs' },
];

interface Context {
  rows: AlignedRow[];
  labelA: string;
  labelB: string;
  onPick: (row: number) => void;
}

/** A button that shows the linked step in the table, when the difference has one. */
function StepLink({
  stepId,
  side,
  runLabel,
  rows,
  onPick,
}: {
  stepId?: string;
  side: 'a' | 'b';
  runLabel: string;
} & Pick<Context, 'rows' | 'onPick'>) {
  const row = stepId ? rows.findIndex((r) => r[side]?.id === stepId) : -1;
  const step = rows[row]?.[side];
  if (!step) return null;
  return (
    <button className="btn btn-ghost btn-sm" onClick={() => onPick(row)}>
      Step {step.index} in {runLabel.toLowerCase()}
    </button>
  );
}

function InsightItem({ d, ctx }: { d: InsightDifference; ctx: Context }) {
  return (
    <li className="cmp-ins-item">
      <span className={weightMark(d.weight)} />
      <div className="cmp-ins-text">
        <span className="diff-label">{d.label}</span>
        <span className="cmp-ins-note">{d.note}</span>
        <dl className="cmp-ins-values">
          <dt className="eyebrow">{ctx.labelA}</dt>
          <dd className="mono diff-a">{d.a}</dd>
          <dt className="eyebrow">{ctx.labelB}</dt>
          <dd className="mono diff-b">{d.b}</dd>
        </dl>
        <div className="cmp-ins-links">
          <StepLink
            stepId={d.aStepId}
            side="a"
            runLabel={ctx.labelA}
            rows={ctx.rows}
            onPick={ctx.onPick}
          />
          <StepLink
            stepId={d.bStepId}
            side="b"
            runLabel={ctx.labelB}
            rows={ctx.rows}
            onPick={ctx.onPick}
          />
        </div>
      </div>
    </li>
  );
}

function GroupBlock({
  title,
  items,
  ctx,
}: {
  title: string;
  items: InsightDifference[];
  ctx: Context;
}) {
  return (
    <details className="cmp-ins-group" open={items.length > 0}>
      <summary className="cmp-ins-summary">
        <span className="cmp-ins-title">{title}</span>
        <span className="chip">
          {items.length ? plural(items.length, 'difference') : 'No differences'}
        </span>
      </summary>
      {items.length > 0 ? (
        <ul className="cmp-ins-list">
          {items.map((d) => (
            <InsightItem key={d.id} d={d} ctx={ctx} />
          ))}
        </ul>
      ) : (
        <p className="cmp-ins-empty">Both runs look the same here.</p>
      )}
    </details>
  );
}

/** Differences beyond the steps, grouped. Each group keeps the most important first. */
export function CompareInsights({ insights, ...ctx }: { insights: InsightDifference[] } & Context) {
  return (
    <section className="cmp-ins" aria-label="Sign-in, cookies, security and APIs">
      <div>
        <h2 className="cmp-ins-heading">Sign-in, cookies, security and APIs</h2>
        <p className="cmp-ins-sub">
          How the two runs differ beyond their steps, most important first. Xray compares only names
          and settings, never cookie or token values.
        </p>
      </div>
      {GROUPS.map((g) => (
        <GroupBlock
          key={g.id}
          title={g.title}
          items={insights.filter((d) => d.group === g.id)}
          ctx={ctx}
        />
      ))}
    </section>
  );
}
