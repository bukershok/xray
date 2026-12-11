import { readFile, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dialog, type BrowserWindow } from 'electron';
import { fromShareFile, ShareFileError, toShareFile } from '@xray/core';
import type { ExportResult, ImportResult } from '../../shared/ipc';
import type { RecordingsStore } from '../store/recordings-store';
import { handle } from './register';

const MAX_IMPORT_BYTES = 100 * 1024 * 1024;

function slug(name: string): string {
  return (
    name
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'recording'
  );
}

async function importText(store: RecordingsStore, text: string): Promise<ImportResult> {
  try {
    const file = fromShareFile(text);
    const summary = await store.save({ ...file.recording, id: randomUUID() });
    return { imported: true, id: summary.id };
  } catch (e) {
    if (e instanceof ShareFileError) return { imported: false, error: e.message };
    throw e;
  }
}

async function importPath(store: RecordingsStore, path: string): Promise<ImportResult> {
  const info = await stat(path);
  if (!info.isFile()) return { imported: false, error: 'That is not a file.' };
  if (info.size > MAX_IMPORT_BYTES)
    return { imported: false, error: 'The file is larger than 100 MB.' };
  return importText(store, await readFile(path, 'utf8'));
}

async function exportRecording(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
  id: string,
): Promise<ExportResult> {
  const recording = await store.load(id);
  const w = win();
  const options = {
    title: 'Share a masked copy',
    defaultPath: `${slug(recording.name)}.xray`,
    filters: [{ name: 'Xray recording', extensions: ['xray'] }],
  };
  const result = w ? await dialog.showSaveDialog(w, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return { saved: false };
  const { text, summary } = toShareFile(recording);
  await writeFile(result.filePath, text, 'utf8');
  return { saved: true, path: result.filePath, summary };
}

async function importWithDialog(
  w: BrowserWindow | undefined,
  store: RecordingsStore,
): Promise<ImportResult> {
  const options = {
    title: 'Open a shared recording',
    properties: ['openFile' as const],
    filters: [{ name: 'Xray recording', extensions: ['xray', 'json'] }],
  };
  const result = w ? await dialog.showOpenDialog(w, options) : await dialog.showOpenDialog(options);
  const path = result.filePaths[0];
  if (result.canceled || !path) return { imported: false };
  return importPath(store, path);
}

/** Exporting a masked copy and importing a shared one. */
export function registerSharingHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  handle(win, 'recordings:export', ({ id }) => exportRecording(win, store, id));
  handle(win, 'recordings:import', () => importWithDialog(win(), store));
  handle(win, 'recordings:import-path', ({ path }) => importPath(store, path));
}
