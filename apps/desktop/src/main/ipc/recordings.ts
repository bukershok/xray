import type { BrowserWindow } from 'electron';
import { analyze, decodeExchange, insightsOf } from '@xray/core';
import type { ReviewModel } from '../../shared/ipc';
import type { RecordingsStore } from '../store/recordings-store';
import { summarize } from '../store/summary';
import { handle } from './register';

async function openRecording(store: RecordingsStore, id: string): Promise<ReviewModel> {
  const recording = await store.load(id);
  const analysis = analyze(recording);
  const byId = new Map(recording.exchanges.map((e) => [e.id, e]));
  const decoded: ReviewModel['decoded'] = {};
  for (const step of analysis.story.steps) {
    const ex = byId.get(step.id);
    const items = ex ? decodeExchange(ex) : [];
    if (items.length) decoded[step.id] = items;
  }
  const summary = summarize(recording, analysis);
  await store.refreshSummary(summary);
  const insights = insightsOf(recording, analysis.story);
  return { summary, recording, analysis, decoded, insights };
}

/** Listing, opening, renaming and deleting saved recordings. */
export function registerRecordingHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  handle(win, 'recordings:list', () => store.list());
  handle(win, 'recordings:open', ({ id }) => openRecording(store, id));
  handle(win, 'recordings:rename', ({ id, name }) => store.rename(id, name));
  handle(win, 'recordings:delete', ({ id }) => store.delete(id));
}
