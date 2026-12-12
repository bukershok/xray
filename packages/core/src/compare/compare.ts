import type { Exchange, Recording } from '../model';
import { hostOf, pathOf } from '../sites';
import { buildStory, stepKey, type Step, type Story } from '../story';
import { align } from './align';
import { diffFacts, type Emit } from './diff';
import { factsOf } from './facts';
import { pairHosts } from './hosts';
import { compareInsights } from './insight-diff';
import { byImportance, pickFirst } from './rank';
import type { AlignedRow, Comparison, Difference } from './types';

/** Replaces id-like path segments, so /orders/8812 and /orders/9910 match. */
export function normalizePath(path: string): string {
  return path
    .split('/')
    .map((seg) =>
      /^\d+$/.test(seg) || /^[0-9a-f]{8,}$/i.test(seg) || /^[0-9a-f-]{32,36}$/i.test(seg)
        ? ':id'
        : seg,
    )
    .join('/');
}

function keyFor(step: Pick<Step, 'method' | 'host' | 'path'>, host: string): string {
  return stepKey({ method: step.method, host, path: normalizePath(step.path) });
}

function redirectKey(ex: Exchange | undefined, map: (h: string) => string): string {
  return ex?.redirectTo
    ? `${map(hostOf(ex.redirectTo))}${normalizePath(pathOf(ex.redirectTo))}`
    : '';
}

/** Both recordings, prepared for row-by-row comparison. */
interface Sides {
  sa: Story;
  sb: Story;
  aKeys: string[];
  bKeys: string[];
  exA: Map<string, Exchange>;
  exB: Map<string, Exchange>;
  mapB: (host: string) => string;
}

interface Repeated {
  row: number;
  step: Step;
}

interface Aligned {
  rows: AlignedRow[];
  differences: Difference[];
  repeated: Repeated[];
}

export function compareRecordings(
  a: Recording,
  b: Recording,
  stories?: { a: Story; b: Story },
): Comparison {
  const sa = stories?.a ?? buildStory(a);
  const sb = stories?.b ?? buildStory(b);
  const { pairs, bToA } = pairHosts(sa, sb);
  const mapB = (host: string) => bToA.get(host) ?? host;
  const sides: Sides = {
    sa,
    sb,
    aKeys: sa.steps.map((s) => keyFor(s, s.host)),
    bKeys: sb.steps.map((s) => keyFor(s, mapB(s.host))),
    exA: new Map(a.exchanges.map((e) => [e.id, e])),
    exB: new Map(b.exchanges.map((e) => [e.id, e])),
    mapB,
  };
  const { rows, differences, repeated } = alignRows(sides);
  addLoopDifference(sides, rows, differences, repeated);

  const insights = compareInsights({ a, b, stories: { a: sa, b: sb }, bToA, rows });
  const first = pickFirst(differences, insights);
  differences.sort(byImportance);
  return { rows, differences, first, hosts: pairs, insights };
}

function alignRows(s: Sides): Aligned {
  const rows: AlignedRow[] = [];
  const differences: Difference[] = [];
  const repeated: Repeated[] = [];

  for (const [i, j] of align(s.aKeys, s.bKeys)) {
    const stepA = i === undefined ? undefined : s.sa.steps[i];
    const stepB = j === undefined ? undefined : s.sb.steps[j];
    const row = rows.length;
    const before = differences.length;
    const emit: Emit = (d) => {
      differences.push({
        ...d,
        id: `${row}:${d.kind}:${d.label}`,
        row,
        aStepId: stepA?.id,
        bStepId: stepB?.id,
      });
    };

    if (stepA && stepB) {
      diffSteps(s, stepA, stepB, emit);
    } else if (stepA?.repeatOf || stepB?.repeatOf) {
      repeated.push({ row, step: (stepA ?? stepB)! });
    } else {
      emitOneSided(stepA, stepB, emit);
    }
    rows.push({
      a: stepA,
      b: stepB,
      key: stepA ? s.aKeys[i!]! : s.bKeys[j!]!,
      differs: differences.length > before,
    });
  }
  return { rows, differences, repeated };
}

function diffSteps(s: Sides, stepA: Step, stepB: Step, emit: Emit): void {
  const fa = factsOf(
    s.exA.get(stepA.id)!,
    redirectKey(s.exA.get(stepA.id), (h) => h),
  );
  const fb = factsOf(s.exB.get(stepB.id)!, redirectKey(s.exB.get(stepB.id), s.mapB));
  diffFacts(fa, fb, emit);
}

function emitOneSided(stepA: Step | undefined, stepB: Step | undefined, emit: Emit): void {
  if (stepA) {
    emit({
      kind: 'step-extra',
      weight: 2,
      label: 'Step only in the first recording',
      a: stepA.title,
      b: '—',
    });
  } else if (stepB) {
    emit({
      kind: 'step-missing',
      weight: 2,
      label: 'Step only in the second recording',
      a: '—',
      b: stepB.title,
    });
  }
}

/** Repeated steps are reported once, as a single loop difference. */
function addLoopDifference(
  s: Sides,
  rows: AlignedRow[],
  differences: Difference[],
  repeated: Repeated[],
): void {
  if (!repeated.length) return;
  const first = repeated[0]!;
  const inA = !!rows[first.row]?.a;
  const loop = (inA ? s.sa : s.sb).loop;
  const text = loop
    ? `steps ${loop.firstIndex} to ${loop.firstIndex + loop.length - 1} run ${loop.times} times`
    : 'repeats steps';
  differences.push({
    id: `${first.row}:loop`,
    kind: 'loop',
    weight: 2,
    row: first.row,
    aStepId: inA ? first.step.id : undefined,
    bStepId: inA ? undefined : first.step.id,
    label: 'Loop',
    a: inA ? text : 'no loop',
    b: inA ? 'no loop' : text,
  });
  for (const r of repeated) if (rows[r.row]) rows[r.row]!.differs = true;
}
