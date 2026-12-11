import type { Exchange, Recording } from '../model';
import { hostOf, pathOf } from '../sites';
import { buildStory, stepKey, type Step, type Story } from '../story';
import { align } from './align';
import { diffFacts } from './diff';
import { factsOf } from './facts';
import { pairHosts } from './hosts';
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

export function compareRecordings(
  a: Recording,
  b: Recording,
  stories?: { a: Story; b: Story },
): Comparison {
  const sa = stories?.a ?? buildStory(a);
  const sb = stories?.b ?? buildStory(b);
  const { pairs, bToA } = pairHosts(sa, sb);
  const mapB = (host: string) => bToA.get(host) ?? host;
  const aKeys = sa.steps.map((s) => keyFor(s, s.host));
  const bKeys = sb.steps.map((s) => keyFor(s, mapB(s.host)));
  const exA = new Map(a.exchanges.map((e) => [e.id, e]));
  const exB = new Map(b.exchanges.map((e) => [e.id, e]));

  const redirectKey = (ex: Exchange | undefined, map: (h: string) => string) =>
    ex?.redirectTo ? `${map(hostOf(ex.redirectTo))}${normalizePath(pathOf(ex.redirectTo))}` : '';

  const rows: AlignedRow[] = [];
  const differences: Difference[] = [];
  const repeated: { row: number; step: Step }[] = [];

  for (const [i, j] of align(aKeys, bKeys)) {
    const stepA = i === undefined ? undefined : sa.steps[i];
    const stepB = j === undefined ? undefined : sb.steps[j];
    const row = rows.length;
    const before = differences.length;
    const emit = (d: Omit<Difference, 'id' | 'row' | 'aStepId' | 'bStepId'>) =>
      differences.push({
        ...d,
        id: `${row}:${d.kind}:${d.label}`,
        row,
        aStepId: stepA?.id,
        bStepId: stepB?.id,
      });

    if (stepA && stepB) {
      const fa = factsOf(
        exA.get(stepA.id)!,
        redirectKey(exA.get(stepA.id), (h) => h),
      );
      const fb = factsOf(exB.get(stepB.id)!, redirectKey(exB.get(stepB.id), mapB));
      diffFacts(fa, fb, emit);
    } else if (stepA?.repeatOf || stepB?.repeatOf) {
      repeated.push({ row, step: (stepA ?? stepB)! });
    } else if (stepA) {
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
    rows.push({
      a: stepA,
      b: stepB,
      key: stepA ? aKeys[i!]! : bKeys[j!]!,
      differs: differences.length > before,
    });
  }

  if (repeated.length) {
    const first = repeated[0]!;
    const inA = !!rows[first.row]?.a;
    const loop = (inA ? sa : sb).loop;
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

  const first = [...differences].sort((x, y) => x.row - y.row).find((d) => d.weight >= 2);
  differences.sort((x, y) => y.weight - x.weight || x.row - y.row);
  return { rows, differences, first, hosts: pairs };
}
