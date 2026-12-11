// Records a test fixture: the raw browser events of one visit to a lab page.
// Run with Electron, with the lab NOT already running (this starts its own):
//   npx electron lab/record-fixture.mjs <fixture-name> <url> [milliseconds to wait]
// Writes packages/core/test/fixtures/<fixture-name>.cdp.json. See docs/decisions/002.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow } from 'electron';

// Sibling hosts of one site for the two-hostname lab (see sso-lab.mjs). Set before the lab loads.
process.env.LAB_SSO_DOMAIN = 'acme.test';
app.commandLine.appendSwitch('host-resolver-rules', 'MAP *.acme.test 127.0.0.1');
// The HTTPS lab uses a throwaway self-signed certificate; trust it in this recorder only.
app.commandLine.appendSwitch('ignore-certificate-errors');
const { startLab } = await import('./server.mjs');
const { startTlsLab } = await import('./tls-lab.mjs');

const [name, url, wait = '6000'] = process.argv.slice(2);
if (!name || !url?.startsWith('http')) {
  console.error('Usage: electron lab/record-fixture.mjs <fixture-name> <url> [wait-ms]');
  process.exit(2);
}
const out = fileURLToPath(
  new URL(`../packages/core/test/fixtures/${name}.cdp.json`, import.meta.url),
);

app.whenReady().then(async () => {
  const stopHttp = startLab();
  const stopTls = startTlsLab();
  const stopLab = () => Promise.all([stopHttp(), stopTls()]);
  const win = new BrowserWindow({
    show: false,
    webPreferences: { partition: `fixture-${Date.now()}`, sandbox: true },
  });
  await win.loadURL('about:blank');
  const dbg = win.webContents.debugger;
  dbg.attach('1.3');
  const events = [];
  dbg.on('message', (_e, method, params) => events.push({ t: Date.now(), method, params }));
  await dbg.sendCommand('Network.enable', { maxPostDataSize: 65536 });
  await dbg.sendCommand('Page.enable');
  await dbg.sendCommand('DOMStorage.enable');
  // The lab identity provider waits for a click; every other lab page drives itself.
  win.webContents.on('did-finish-load', () => {
    if (win.webContents.getURL().includes(':4200/sso')) {
      void win.webContents.executeJavaScript("document.getElementById('signin')?.click()");
    }
  });
  win.loadURL(url).catch(() => undefined); // navigation errors are part of what we record
  await new Promise((r) => setTimeout(r, Number(wait)));
  writeFileSync(out, JSON.stringify({ events }, null, 1));
  console.log(`${name}: ${events.length} events, ended at ${win.webContents.getURL()}`);
  await stopLab();
  app.quit();
});
