import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dialog, type BrowserWindow, type SaveDialogOptions } from 'electron';
import {
  fromShareFile,
  harToRecording,
  markdownReport,
  ShareFileError,
  toShareFile,
} from '@xray/core';
import type { ExportResult, ImportResult, ReportResult } from '../../shared/ipc';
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

async function importHar(
  store: RecordingsStore,
  text: string,
  name: string,
): Promise<ImportResult> {
  const result = harToRecording(text, { id: randomUUID(), name });
  if (!result.ok) return { imported: false, error: result.error };
  const summary = await store.save(result.recording);
  return { imported: true, id: summary.id, source: 'har', skipped: result.skipped };
}

async function importText(
  store: RecordingsStore,
  text: string,
  path: string,
): Promise<ImportResult> {
  if (extname(path).toLowerCase() === '.har') {
    return importHar(store, text, basename(path, extname(path)));
  }
  try {
    const file = fromShareFile(text);
    const summary = await store.save({ ...file.recording, id: randomUUID() });
    return { imported: true, id: summary.id, source: 'share' };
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
  return importText(store, await readFile(path, 'utf8'), path);
}

async function exportRecording(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
  id: string,
): Promise<ExportResult> {
  const recording = await store.load(id);
  const path = await askWhereToSave(win(), {
    title: 'Share a masked copy',
    defaultPath: `${slug(recording.name)}.xray`,
    filters: [{ name: 'Xray recording', extensions: ['xray'] }],
  });
  if (!path) return { saved: false };
  const { text, summary } = toShareFile(recording);
  await writeFile(path, text, 'utf8');
  return { saved: true, path, summary };
}

async function askWhereToSave(
  w: BrowserWindow | undefined,
  options: SaveDialogOptions,
): Promise<string | undefined> {
  const result = w ? await dialog.showSaveDialog(w, options) : await dialog.showSaveDialog(options);
  return result.canceled ? undefined : result.filePath;
}

/** A masked Markdown report for a ticket. The report masks the recording itself first. */
async function saveReport(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
  id: string,
): Promise<ReportResult> {
  const recording = await store.load(id);
  const path = await askWhereToSave(win(), {
    title: 'Save a report for a ticket',
    defaultPath: `${slug(recording.name)}-report.md`,
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  });
  if (!path) return { saved: false };
  await writeFile(path, markdownReport(recording), 'utf8');
  return { saved: true, path };
}

async function importWithDialog(
  w: BrowserWindow | undefined,
  store: RecordingsStore,
): Promise<ImportResult> {
  const options = {
    title: 'Open a shared recording or a HAR file',
    properties: ['openFile' as const],
    filters: [{ name: 'Xray recording or HAR file', extensions: ['xray', 'json', 'har'] }],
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
  handle(win, 'recordings:report', ({ id }) => saveReport(win, store, id));
}
