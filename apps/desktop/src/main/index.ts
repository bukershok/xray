import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, nativeTheme, shell } from 'electron';
import { fileChromeSettings } from './chrome';
import { registerHandlers } from './ipc/handlers';
import { allowOnlySelfCapture } from './ipc/video';
import { buildMenu } from './menu';
import { keychainKeyProvider, testKeyProvider } from './store/key-provider';
import { RecordingsStore } from './store/recordings-store';

const here = fileURLToPath(new URL('.', import.meta.url));
const dev = !app.isPackaged;
// Tests run against their own data folder and a fixed key, so no keychain prompt appears.
if (dev && process.env.XRAY_USER_DATA) app.setPath('userData', process.env.XRAY_USER_DATA);

let mainWindow: BrowserWindow | undefined;
const getWindow = () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined);

function createWindow(): void {
  const isMac = process.platform === 'darwin';
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    title: 'Xray',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b0d11' : '#f6f7f9',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    webPreferences: {
      preload: join(here, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    },
  });
  const wc = mainWindow.webContents;
  // The app window never navigates away or opens windows; outside links go to the default browser.
  wc.on('will-navigate', (event) => event.preventDefault());
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // Refuses every permission, except the window recording itself for a flow map video.
  allowOnlySelfCapture(mainWindow);
  mainWindow.once('ready-to-show', () => mainWindow?.show());

  if (dev && process.env.ELECTRON_RENDERER_URL)
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void mainWindow.loadFile(join(here, '../renderer/index.html'));
}

void app.whenReady().then(() => {
  const keys =
    dev && process.env.XRAY_TEST_KEYS === '1'
      ? testKeyProvider()
      : keychainKeyProvider(join(app.getPath('userData'), 'key.bin'));
  const store = new RecordingsStore(join(app.getPath('userData'), 'recordings'), keys);
  const userData = app.getPath('userData');
  const shutDown = registerHandlers(getWindow, {
    store,
    dataDir: userData,
    chromeSettings: fileChromeSettings(join(userData, 'chrome-settings.json')),
  });
  // Closing Xray closes the Xray browser: nothing is left running that Xray started.
  let closing = false;
  app.on('before-quit', (event) => {
    if (closing) return;
    closing = true;
    event.preventDefault();
    void shutDown().finally(() => app.quit());
  });
  buildMenu(getWindow, dev);
  createWindow();
  app.on('activate', () => {
    if (!getWindow()) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
