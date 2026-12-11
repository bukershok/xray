import { readFile, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dialog, type BrowserWindow } from 'electron';
import {
  analyze,
  compareRecordings,
  decodeExchange,
  fromShareFile,
  insightsOf,
  ShareFileError,
  toShareFile,
} from '@xray/core';
import { EVENTS } from '../../shared/channels';
import type { ExportResult, ImportResult, ReviewModel } from '../../shared/ipc';
import { CaptureSession } from '../capture/session';
import { normalizeStartUrl } from '../capture/url';
import type { RecordingsStore } from '../store/recordings-store';
import { summarize } from '../store/summary';
import { handle } from './register';

const MAX_IMPORT_BYTES = 100 * 1024 * 1024;
const STATUS_RANK = { problem: 0, warning: 1, ok: 2 } as const;

function slug(name: string): string {
  return (
    name
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'recording'
  );
}

export function registerHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  let capture: CaptureSession | undefined;

  const send = (channel: string, payload: unknown) => {
    const w = win();
    if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  };

  async function importText(text: string): Promise<ImportResult> {
    try {
      const file = fromShareFile(text);
      const summary = await store.save({ ...file.recording, id: randomUUID() });
      return { imported: true, id: summary.id };
    } catch (e) {
      if (e instanceof ShareFileError) return { imported: false, error: e.message };
      throw e;
    }
  }

  async function importPath(path: string): Promise<ImportResult> {
    const info = await stat(path);
    if (!info.isFile()) return { imported: false, error: 'That is not a file.' };
    if (info.size > MAX_IMPORT_BYTES)
      return { imported: false, error: 'The file is larger than 100 MB.' };
    return importText(await readFile(path, 'utf8'));
  }

  handle(win, 'recordings:list', () => store.list());

  handle(win, 'recordings:open', async ({ id }): Promise<ReviewModel> => {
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
  });

  handle(win, 'recordings:rename', ({ id, name }) => store.rename(id, name));
  handle(win, 'recordings:delete', ({ id }) => store.delete(id));

  handle(win, 'recordings:export', async ({ id }): Promise<ExportResult> => {
    const recording = await store.load(id);
    const w = win();
    const options = {
      title: 'Share a masked copy',
      defaultPath: `${slug(recording.name)}.xray`,
      filters: [{ name: 'Xray recording', extensions: ['xray'] }],
    };
    const result = w
      ? await dialog.showSaveDialog(w, options)
      : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return { saved: false };
    const { text, summary } = toShareFile(recording);
    await writeFile(result.filePath, text, 'utf8');
    return { saved: true, path: result.filePath, summary };
  });

  handle(win, 'recordings:import', async (): Promise<ImportResult> => {
    const w = win();
    const options = {
      title: 'Open a shared recording',
      properties: ['openFile' as const],
      filters: [{ name: 'Xray recording', extensions: ['xray', 'json'] }],
    };
    const result = w
      ? await dialog.showOpenDialog(w, options)
      : await dialog.showOpenDialog(options);
    const path = result.filePaths[0];
    if (result.canceled || !path) return { imported: false };
    return importPath(path);
  });

  handle(win, 'recordings:import-path', ({ path }) => importPath(path));

  handle(win, 'compare:run', async ({ a, b }) => {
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
  });

  handle(win, 'capture:start', async (input) => {
    const w = win();
    if (!w) throw new Error('The app window is not open.');
    const target = normalizeStartUrl(input.url);
    if ('error' in target) throw new Error(target.error);
    await capture?.close();
    capture = await CaptureSession.start(w, { ...input, url: target.url }, (state) =>
      send(EVENTS.capture, state),
    );
    send(EVENTS.capture, capture.live());
  });

  handle(win, 'capture:stop', async () => {
    if (!capture) throw new Error('No recording is running.');
    const current = capture;
    capture = undefined;
    // Read the last live state before stop() destroys the browser view.
    const last = current.live();
    const recording = await current.stop();
    send(EVENTS.capture, { ...last, active: false });
    return store.save(recording);
  });

  handle(win, 'capture:cancel', async () => {
    await capture?.close();
    capture = undefined;
  });

  handle(win, 'capture:navigate', ({ url }) => {
    const target = normalizeStartUrl(url);
    if ('error' in target) throw new Error(target.error);
    capture?.navigate(target.url);
  });
  handle(win, 'capture:back', () => capture?.back());
  handle(win, 'capture:forward', () => capture?.forward());
  handle(win, 'capture:reload', () => capture?.reload());
  handle(win, 'capture:bounds', (bounds) => capture?.setBounds(bounds));
}
