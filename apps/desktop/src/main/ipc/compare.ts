import type { BrowserWindow } from 'electron';
import { analyze, compareRecordings } from '@xray/core';
import type { RecordingsStore } from '../store/recordings-store';
import { summarize } from '../store/summary';
import { handle } from './register';

const STATUS_RANK = { problem: 0, warning: 1, ok: 2 } as const;

async function compareIds(store: RecordingsStore, a: string, b: string) {
  // Put the run with problems first, whichever one the person started from.
  const sides = await Promise.all(
    [a, b].map(async (id) => {
      const recording = await store.load(id);
      const analysis = analyze(recording);
      return { recording, analysis, summary: summarize(recording, analysis) };
    }),
  );
  const [first, second] = sides.sort(
    (x, y) => STATUS_RANK[x.summary.status] - STATUS_RANK[y.summary.status],
  );
  if (!first || !second) throw new Error('Two recordings are needed to compare.');
  return {
    failingFirst: first.summary.status !== second.summary.status,
    a: first.summary,
    b: second.summary,
    aStory: first.analysis.story,
    bStory: second.analysis.story,
    comparison: compareRecordings(first.recording, second.recording, {
      a: first.analysis.story,
      b: second.analysis.story,
    }),
  };
}

/** Comparing two saved recordings. */
export function registerCompareHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  handle(win, 'compare:run', ({ a, b }) => compareIds(store, a, b));
}
