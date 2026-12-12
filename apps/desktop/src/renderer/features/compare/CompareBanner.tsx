import type { Difference, InsightDifference } from '@xray/core';
import { Icon } from '../../components/Icon';
import { plural } from '../../format';
import { weightMark } from './marks';

type First = Difference | InsightDifference;

/** Differences listed beside the first one; the table below shows them all. */
const MAX_DIFFS_SHOWN = 7;

function DiffLine({ d, onPick, active }: { d: Difference; onPick: () => void; active: boolean }) {
  return (
    <button className={active ? 'diff diff-on' : 'diff'} onClick={onPick}>
      <span className={weightMark(d.weight)} />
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

interface Labels {
  labelA: string;
  labelB: string;
}

function FirstValues({ first, labelA, labelB }: { first: First } & Labels) {
  return (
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
  );
}

function bannerBody(first: First | undefined, failingFirst: boolean): string {
  const fix = 'Change the failing run to match the working one here first.';
  if (first && 'group' in first) return failingFirst ? `${first.note} ${fix}` : first.note;
  if (first && failingFirst) return `${fix} Later differences are often caused by this one.`;
  return first
    ? 'This is the earliest place where the two runs differ in a way that matters.'
    : 'If one run still fails, the cause is likely on the server, not in what the browser sent.';
}

function BannerMain({
  first,
  failingFirst,
  ...labels
}: { first?: First; failingFirst: boolean } & Labels) {
  return (
    <div className="cmp-banner-main">
      <p className="cmp-banner-eyebrow">
        <span className={first ? 'mark mark-critical' : 'mark mark-good'} />
        {first ? 'First difference that matters' : 'Result'}
      </p>
      <h2 className="cmp-banner-title">
        {first ? first.label : 'Both runs follow the same steps with the same settings.'}
      </h2>
      {first && <FirstValues first={first} {...labels} />}
      <p className="cmp-banner-body">{bannerBody(first, failingFirst)}</p>
    </div>
  );
}

interface DiffPick {
  activeRow?: number;
  onPick: (row: number) => void;
}

function BannerSide({ differences, activeRow, onPick }: { differences: Difference[] } & DiffPick) {
  return (
    <div className="cmp-banner-side">
      <p className="eyebrow">
        {differences.length > MAX_DIFFS_SHOWN
          ? `The ${MAX_DIFFS_SHOWN} most important of ${differences.length} differences`
          : `${plural(differences.length, 'difference')}, most important first`}
      </p>
      <div className="diff-list">
        {differences.slice(0, MAX_DIFFS_SHOWN).map((d) => (
          <DiffLine key={d.id} d={d} active={activeRow === d.row} onPick={() => onPick(d.row)} />
        ))}
      </div>
    </div>
  );
}

/** The first difference that matters, with the most important ones beside it. */
export function CompareBanner({
  first,
  differences,
  failingFirst,
  labelA,
  labelB,
  activeRow,
  onPick,
}: {
  first?: First;
  differences: Difference[];
  failingFirst: boolean;
} & Labels &
  DiffPick) {
  return (
    <section
      className={first ? 'cmp-banner cmp-banner-critical' : 'cmp-banner cmp-banner-good'}
      aria-label="First difference"
    >
      <BannerMain first={first} failingFirst={failingFirst} labelA={labelA} labelB={labelB} />
      {differences.length > 0 && (
        <BannerSide differences={differences} activeRow={activeRow} onPick={onPick} />
      )}
    </section>
  );
}
