import { insightsOf } from '../insights';
import type { Recording } from '../model';
import type { Story } from '../story';
import { diffApis } from './api-diff';
import { diffCookies } from './cookie-diff';
import { diffHeaders } from './headers-diff';
import { hostMappers, type InsightDiffer, type InsightFinding } from './insight-sides';
import { byImportance } from './rank';
import { diffSecurity } from './security-diff';
import { diffSignIn } from './signin-diff';
import type { AlignedRow, InsightDifference } from './types';

/** The parts of the insights that are compared. Add a differ here; nothing else changes. */
const INSIGHT_DIFFERS: InsightDiffer[] = [
  diffSignIn,
  diffCookies,
  diffSecurity,
  diffHeaders,
  diffApis,
];

export interface InsightInput {
  a: Recording;
  b: Recording;
  stories: { a: Story; b: Story };
  /** Hosts of the second run to their partners in the first. */
  bToA: Map<string, string>;
  rows: AlignedRow[];
}

/** Turns exchange links into step links, for exchanges that are steps of the aligned table. */
function rowLinker(rows: AlignedRow[]) {
  const rowA = new Map<string, number>();
  const rowB = new Map<string, number>();
  rows.forEach((r, i) => {
    if (r.a) rowA.set(r.a.id, i);
    if (r.b) rowB.set(r.b.id, i);
  });
  return ({ aExchangeId, bExchangeId, ...f }: InsightFinding, i: number): InsightDifference => {
    const ra = aExchangeId === undefined ? undefined : rowA.get(aExchangeId);
    const rb = bExchangeId === undefined ? undefined : rowB.get(bExchangeId);
    const linked = [ra, rb].filter((r): r is number => r !== undefined);
    return {
      ...f,
      id: `insight:${i}:${f.kind}:${f.label}`,
      row: linked.length ? Math.min(...linked) : undefined,
      aStepId: ra === undefined ? undefined : aExchangeId,
      bStepId: rb === undefined ? undefined : bExchangeId,
    };
  };
}

/** How the two runs differ in sign-in, cookies, security and APIs. Most important first. */
export function compareInsights(input: InsightInput): InsightDifference[] {
  const sides = {
    a: insightsOf(input.a, input.stories.a),
    b: insightsOf(input.b, input.stories.b),
    recA: input.a,
    recB: input.b,
    ...hostMappers(input.bToA),
  };
  const found: InsightFinding[] = [];
  for (const differ of INSIGHT_DIFFERS) differ(sides, (f) => found.push(f));
  return found.map(rowLinker(input.rows)).sort(byImportance);
}
