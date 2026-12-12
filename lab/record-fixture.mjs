// Records a test fixture: the raw browser events of one visit to a lab page.
// Run with Electron, with the lab NOT already running (this starts its own):
//   npx electron lab/record-fixture.mjs <fixture-name> <url> [milliseconds to wait]
// Writes packages/core/test/fixtures/<fixture-name>.cdp.json. See docs/decisions/002.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow } from 'electron';

// Sibling hosts of one site for the two-hostname lab (see sso-lab.mjs). Set before the lab loads.
process.env.LAB_SSO_DOMAIN = 'acme.test';
// The privacy lab (privacy-lab.mjs) also plays an analytics service, a consent banner and two
// outside sites: map their names here too, so no request leaves this computer.
app.commandLine.appendSwitch(
  'host-resolver-rules',
  [
    'MAP *.acme.test 127.0.0.1',
    'MAP *.other.test 127.0.0.1',
    'MAP www.google-analytics.com 127.0.0.1',
    'MAP cdn.cookielaw.org 127.0.0.1',
  ].join(', '),
);
// The HTTPS lab uses a throwaway self-signed certificate; trust it in this recorder only.
app.commandLine.appendSwitch('ignore-certificate-errors');
const { startLab } = await import('./server.mjs');
const { startTlsLab } = await import('./tls-lab.mjs');
const { startPrivacyLab } = await import('./privacy-lab.mjs');

const [name, url, wait = '6000'] = process.argv.slice(2);
if (!name || !url?.startsWith('http')) {
  console.error('Usage: electron lab/record-fixture.mjs <fixture-name> <url> [wait-ms]');
  process.exit(2);
}
const out = fileURLToPath(
  new URL(`../packages/core/test/fixtures/${name}.cdp.json`, import.meta.url),
);

// A copy of the recorder's certificate step (apps/desktop/src/main/capture/certificates.ts): when
// an origin answers over a new TLS connection and its chain is not known yet, ask for it and add it
// as an Xray.certificateChain event (CERTIFICATE_CHAIN_EVENT in packages/core). Same limits.
const MAX_CHAIN_ORIGINS = 50;
const MAX_CHAIN_CERTIFICATES = 8;
const MAX_CHAIN_TRIES = 3;
function chainAsker(dbg, events) {
  const tries = new Map();
  const busy = new Set(); // origins with a chain, or with a question still open
  return (method, params) => {
    const r =
      method === 'Network.responseReceived'
        ? params.response
        : method === 'Network.requestWillBeSent'
          ? params.redirectResponse
          : undefined;
    if (!r?.securityDetails || r.connectionReused === true) return;
    const origin = new URL(r.url).origin;
    const n = tries.get(origin) ?? 0;
    if (busy.has(origin) || n >= MAX_CHAIN_TRIES || (!n && tries.size >= MAX_CHAIN_ORIGINS)) return;
    tries.set(origin, n + 1);
    busy.add(origin);
    dbg.sendCommand('Network.getCertificate', { origin }).then(
      ({ tableNames }) => {
        const chain = tableNames.slice(0, MAX_CHAIN_CERTIFICATES);
        if (!chain.length) return void busy.delete(origin); // empty for a redirect-only host
        events.push({ t: Date.now(), method: 'Xray.certificateChain', params: { origin, chain } });
      },
      (err) => {
        busy.delete(origin);
        console.warn(`No certificate chain for ${origin}: ${err.message}`);
      },
    );
  };
}

app.whenReady().then(async () => {
  const stopHttp = startLab();
  const stopTls = startTlsLab();
  const stopPrivacy = startPrivacyLab();
  const stopLab = () => Promise.all([stopHttp(), stopTls(), stopPrivacy()]);
  const win = new BrowserWindow({
    show: false,
    webPreferences: { partition: `fixture-${Date.now()}`, sandbox: true },
  });
  await win.loadURL('about:blank');
  const dbg = win.webContents.debugger;
  dbg.attach('1.3');
  const events = [];
  const askChain = chainAsker(dbg, events);
  dbg.on('message', (_e, method, params) => {
    events.push({ t: Date.now(), method, params });
    askChain(method, params);
  });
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
