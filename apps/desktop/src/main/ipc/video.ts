import { writeFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { dialog, type BrowserWindow, type SaveDialogOptions } from 'electron';
import type { SaveVideoResult } from '../../shared/ipc';
import { handle } from './register';

const VIDEO_EXTENSION = 'webm';
const MAX_FILE_NAME = 80;

function fileName(suggested: string): string {
  const slug = suggested
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, MAX_FILE_NAME);
  return `${slug || 'flow-map'}.${VIDEO_EXTENSION}`;
}

async function askWhereToSave(
  w: BrowserWindow | undefined,
  options: SaveDialogOptions,
): Promise<string | undefined> {
  const result = w ? await dialog.showSaveDialog(w, options) : await dialog.showSaveDialog(options);
  return result.canceled ? undefined : result.filePath;
}

/** Writes the video where the person chose. The window never gives a path. */
async function saveVideo(
  w: BrowserWindow | undefined,
  suggestedName: string,
  data: Uint8Array,
): Promise<SaveVideoResult> {
  const chosen = await askWhereToSave(w, {
    title: 'Save the flow map video',
    defaultPath: fileName(suggestedName),
    filters: [{ name: 'WebM video', extensions: [VIDEO_EXTENSION] }],
  });
  if (!chosen) return { saved: false };
  // Some Linux dialogs do not add the extension. A name we added must not replace a file
  // the person never saw in the dialog.
  const added = extname(chosen).toLowerCase() !== `.${VIDEO_EXTENSION}`;
  const path = added ? `${chosen}.${VIDEO_EXTENSION}` : chosen;
  try {
    await writeFile(path, data, { flag: added ? 'wx' : 'w' });
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'EEXIST') {
      throw new Error(
        `${basename(path)} already exists. Record the video again and choose another name.`,
        {
          cause: e,
        },
      );
    }
    throw e;
  }
  return { saved: true, path };
}

/** Saving a flow map video recorded in the window. */
export function registerVideoHandlers(win: () => BrowserWindow | undefined): void {
  handle(win, 'video:save', ({ suggestedName, data }) => saveVideo(win(), suggestedName, data));
}

/**
 * The app window may record itself, and nothing else: no other window, no screen, no sound.
 * Every other permission stays refused. Recorded sites run in their own sessions, so they
 * never reach these handlers; the frame check still stops any frame but the app's own page.
 */
export function allowOnlySelfCapture(win: BrowserWindow): void {
  const ses = win.webContents.session;
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const audio = 'mediaTypes' in details && details.mediaTypes?.includes('audio');
    callback(
      permission === 'display-capture' && wc === win.webContents && details.isMainFrame && !audio,
    );
  });
  ses.setDisplayMediaRequestHandler((request, callback) => {
    const own = win.isDestroyed() ? undefined : win.webContents.mainFrame;
    const frame = request.frame;
    const isOwnPage =
      !!own && !!frame && frame.processId === own.processId && frame.routingId === own.routingId;
    if (!isOwnPage || !request.videoRequested || !request.userGesture) {
      callback(null);
      return;
    }
    callback({ video: frame });
  });
}
