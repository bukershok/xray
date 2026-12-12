import type { BrowserWindow } from 'electron';
import { analyze, compareRecordings } from '@xray/core';
import type { RecordingsStore } from '../store/recordings-store';
import { summarize } from '../store/summary';
import { handle } from './register';

const failing = (side: { summary: { status: string } }) => side.summary.status === 'problem';

async function compareIds(store: RecordingsStore, a: string, b: string) {
  // A failing run goes first when the other one works; otherwise the earlier run goes first.
  const sides = await Promise.all(
    [a, b].map(async (id) => {
      const recording = await store.load(id);
      const analysis = analyze(recording);
      return { recording, analysis, summary: summarize(recording, analysis) };
    }),
  );
  const [first, second] = sides.sort(
    (x, y) =>
      Number(failing(y)) - Number(failing(x)) || x.recording.startedAt - y.recording.startedAt,
  );
  if (!first || !second) throw new Error('Two recordings are needed to compare.');
  return {
    failingFirst: failing(first) && !failing(second),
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
