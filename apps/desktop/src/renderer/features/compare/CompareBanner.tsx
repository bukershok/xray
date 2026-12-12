import type { Difference, InsightDifference } from '@xray/core';
import { Icon } from '../../components/Icon';
import { plural } from '../../format';
import { weightMark } from './marks';
import './banner.css';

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

/** How many of the two runs have problems: 0, 1 or 2. */
type Problems = number;

const SAME_TEXT: Record<Problems, string> = {
  0: 'Both runs worked, and the browser did the same things in each.',
  1: 'One run has a problem, but the browser sent the same things in both. The cause is likely on the server.',
  2: 'Both runs have problems, and the browser sent the same things in both. The cause is likely on the server, or the same in both runs.',
};

function bannerBody(first: First | undefined, failingFirst: boolean, problems: Problems): string {
  const fix = 'Change the failing run to match the working one here first.';
  if (first && 'group' in first) return failingFirst ? `${first.note} ${fix}` : first.note;
  if (first && failingFirst) return `${fix} Later differences are often caused by this one.`;
  return first
    ? 'This is the earliest place where the two runs differ in a way that matters.'
    : (SAME_TEXT[problems] ?? '');
}

/** Red only when a difference likely explains a failure; green only when both runs worked. */
function bannerTone(first: First | undefined, failingFirst: boolean, problems: Problems): string {
  if (first) return failingFirst ? 'critical' : 'neutral';
  return problems === 0 ? 'good' : 'neutral';
}

interface Outcome {
  first?: First;
  failingFirst: boolean;
  problems: Problems;
}

function BannerMain({ first, failingFirst, problems, ...labels }: Outcome & Labels) {
  const tone = bannerTone(first, failingFirst, problems);
  return (
    <div className="cmp-banner-main">
      <p className="cmp-banner-eyebrow">
        <span className={`mark mark-${tone}`} />
        {first ? 'First difference that matters' : 'Result'}
      </p>
      <h2 className="cmp-banner-title">
        {first ? first.label : 'Both runs follow the same steps with the same settings.'}
      </h2>
      {first && <FirstValues first={first} {...labels} />}
      <p className="cmp-banner-body">{bannerBody(first, failingFirst, problems)}</p>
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
  differences,
  activeRow,
  onPick,
  ...outcome
}: { differences: Difference[] } & Outcome & Labels & DiffPick) {
  const tone = bannerTone(outcome.first, outcome.failingFirst, outcome.problems);
  return (
    <section className={`cmp-banner cmp-banner-${tone}`} aria-label="First difference">
      <BannerMain {...outcome} />
      {differences.length > 0 && (
        <BannerSide differences={differences} activeRow={activeRow} onPick={onPick} />
      )}
    </section>
  );
}
