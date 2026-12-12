import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { EVENTS } from '../shared/channels';
import type { Channel, LiveState, MenuCommand, XrayApi } from '../shared/ipc';

const invoke = <T>(channel: Channel, input?: unknown) =>
  ipcRenderer.invoke(channel, input) as Promise<T>;

function subscribe<T>(event: string, listener: (payload: T) => void): () => void {
  const wrapped = (_e: unknown, payload: T) => listener(payload);
  ipcRenderer.on(event, wrapped);
  return () => ipcRenderer.removeListener(event, wrapped);
}

const api: XrayApi = {
  listRecordings: () => invoke('recordings:list'),
  openRecording: (id) => invoke('recordings:open', { id }),
  renameRecording: (id, name) => invoke('recordings:rename', { id, name }),
  deleteRecording: (id) => invoke('recordings:delete', { id }),
  exportRecording: (id) => invoke('recordings:export', { id }),
  importRecording: () => invoke('recordings:import'),
  importDroppedFile: (file) =>
    invoke('recordings:import-path', { path: webUtils.getPathForFile(file) }),
  saveReport: (id) => invoke('recordings:report', { id }),
  copyRequest: (input) => invoke('request:copy', input),
  compare: (a, b) => invoke('compare:run', { a, b }),
  startCapture: (input) => invoke('capture:start', input),
  stopCapture: () => invoke('capture:stop'),
  cancelCapture: () => invoke('capture:cancel'),
  navigate: (url) => invoke('capture:navigate', { url }),
  back: () => invoke('capture:back'),
  forward: () => invoke('capture:forward'),
  reload: () => invoke('capture:reload'),
  setBrowserBounds: (bounds) => invoke('capture:bounds', bounds),
  onCapture: (listener) => subscribe<LiveState>(EVENTS.capture, listener),
  onMenu: (listener) => subscribe<MenuCommand>(EVENTS.menu, listener),
  platform: process.platform,
};

contextBridge.exposeInMainWorld('xray', api);
