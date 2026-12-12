import type { Difference, InsightDifference } from './types';

type Ranked = Pick<Difference, 'weight'> & { row?: number };

/** The weight a difference needs to count as one that matters. */
const MATTERS = 2;

/** Most important first: state before flow before minor, then the earliest row. No row goes last. */
export function byImportance(x: Ranked, y: Ranked): number {
  return y.weight - x.weight || (x.row ?? Infinity) - (y.row ?? Infinity);
}

/**
 * The earliest step difference that matters stays first, since later ones are often caused by it.
 * An insight difference takes its place only when it weighs more, for example a login cookie that
 * one run never got while the steps differ only in the address the run started from.
 */
export function pickFirst(
  steps: Difference[],
  insights: InsightDifference[],
): Difference | InsightDifference | undefined {
  const step = [...steps].sort((x, y) => x.row - y.row).find((d) => d.weight >= MATTERS);
  const insight = [...insights].sort(byImportance)[0];
  if (!insight || insight.weight < MATTERS) return step;
  return !step || insight.weight > step.weight ? insight : step;
}
