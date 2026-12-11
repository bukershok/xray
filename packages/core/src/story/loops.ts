import type { Loop, Step } from './types';

const MAX_CYCLE = 12;

interface Candidate {
  start: number;
  period: number;
  covered: number;
}

/** How far the cycle of `period` steps starting at `start` keeps repeating. */
function coverageFrom(keys: string[], start: number, period: number): number {
  let covered = period;
  while (
    start + covered < keys.length &&
    keys[start + covered] === keys[start + (covered % period)]
  ) {
    covered++;
  }
  return covered;
}

/**
 * Every run of steps that repeats one cycle at least twice, longest first. Keys identify a step
 * without its query string, so changing ids still match.
 */
export function findLoops(keys: string[]): Loop[] {
  const found: Candidate[] = [];
  for (let start = 0; start < keys.length; start++) {
    for (let period = 1; period <= MAX_CYCLE && start + period * 2 <= keys.length; period++) {
      const covered = coverageFrom(keys, start, period);
      // A single step repeating twice (a refresh) is not a loop worth reporting.
      if (covered < period * 2 || (period === 1 && covered < 3)) continue;
      found.push({ start, period, covered });
    }
  }
  return found
    .sort((a, b) => b.covered - a.covered || a.period - b.period || a.start - b.start)
    .map((c) => ({
      firstIndex: c.start + 1,
      length: c.period,
      // Only full rounds count: two and a half rounds ran twice.
      times: Math.floor(c.covered / c.period),
    }));
}

/** How many steps a loop covers, counting a partial last round. */
export function loopCoverage(loop: Loop, keys: string[]): number {
  return coverageFrom(keys, loop.firstIndex - 1, loop.length);
}

/**
 * A repeat is a loop worth reporting only when the browser is stuck: a redirect is part of each
 * round, and it ran at least three times or was still going when the recording ended. A form
 * sent twice that then moves on (a typo, then the right password) is not a loop.
 */
export function isStuckLoop(loop: Loop, steps: Pick<Step, 'status'>[], covered: number): boolean {
  const start = loop.firstIndex - 1;
  const cycle = steps.slice(start, start + loop.length);
  const redirects = cycle.some((s) => s.status !== undefined && s.status >= 300 && s.status < 400);
  const endsInLoop = start + covered >= steps.length;
  return redirects && (loop.times >= 3 || endsInLoop);
}
