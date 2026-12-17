// Records a test fixture from the installed Chrome, with one lab extension loaded: the raw
// browser events of the page and of the extension's background, each with its session.
// Run with Node. It starts its own lab; set LAB_RUNNING=1 when the lab is already up:
//   node lab/record-chrome-fixture.mjs <fixture-name> <extension-folder> <url> [milliseconds] [full|top]
// "full" (the default) asks Chrome for whole call stacks, as Xray does for an extension under
// test. "top" leaves Chrome's default of one line, as Xray does in the everyday Xray browser.
// Writes packages/core/test/fixtures/<fixture-name>.cdp.json. See docs/decisions/002 and 010.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPrivacyLab } from './privacy-lab.mjs';
import { startLab } from './server.mjs';

const CHROME =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [name, extensionFolder, url, wait = '6000', stacks = 'full'] = process.argv.slice(2);
if (!name || !extensionFolder || !url?.startsWith('http')) {
  console.error(
    'Usage: node lab/record-chrome-fixture.mjs <fixture-name> <extension-folder> <url> [wait-ms]',
  );
  process.exit(2);
}
const out = fileURLToPath(
  new URL(`../packages/core/test/fixtures/${name}.cdp.json`, import.meta.url),
);

// LAB_RUNNING=1: the lab is already up in another terminal (npm run lab).
const stopHttp = process.env.LAB_RUNNING ? async () => undefined : startLab();
const stopPrivacy = startPrivacyLab();
const stopLab = () => Promise.all([stopHttp(), stopPrivacy()]);
// Only these are kept. Runtime events (console lines) are never part of a recording.
const KEPT = /^(Network|Page|DOMStorage)\./;
const profile = mkdtempSync(join(tmpdir(), 'xray-fixture-'));
const chrome = spawn(
  CHROME,
  [
    '--remote-debugging-pipe',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--headless=new',
    // The lab's made-up hosts: mapped here, so no request leaves this computer.
    '--host-resolver-rules=MAP *.other.test 127.0.0.1, MAP *.acme.test 127.0.0.1, MAP www.google-analytics.com 127.0.0.1, MAP cdn.cookielaw.org 127.0.0.1',
    // The HTTPS lab uses a throwaway self-signed certificate; trust it in this recorder only.
    '--ignore-certificate-errors',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
);

const waiting = new Map();
const events = [];
const sessions = {};
let extensionId;
let pageSession;
let nextId = 0;
let buffer = '';

function send(method, params = {}, sessionId) {
  return new Promise((done) => {
    const id = ++nextId;
    waiting.set(id, done);
    chrome.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  });
}

function onAttached({ sessionId, targetInfo }) {
  const ownWorker =
    targetInfo.type === 'service_worker' &&
    targetInfo.url.startsWith(`chrome-extension://${extensionId}/`);
  if (targetInfo.type === 'page' && !pageSession) pageSession = sessionId;
  if (ownWorker) sessions[sessionId] = { extensionId };
  if (targetInfo.type === 'page' || ownWorker) {
    sessions[sessionId] ??= {};
    void send('Network.enable', { maxPostDataSize: 65536 }, sessionId);
  }
  if (targetInfo.type === 'page') {
    if (stacks === 'full') {
      sessions[sessionId].fullStacks = true;
      void send('Runtime.enable', {}, sessionId);
    }
    void send('Page.enable', {}, sessionId);
    void send('DOMStorage.enable', {}, sessionId);
  }
  void send('Runtime.runIfWaitingForDebugger', {}, sessionId);
}

function onEvent({ method, params, sessionId }) {
  if (method === 'Target.attachedToTarget') return onAttached(params);
  if (!sessionId || !(sessionId in sessions)) return;
  if (KEPT.test(method)) events.push({ t: Date.now(), method, params, session: sessionId });
  // The lab identity provider waits for a click; every other lab page drives itself.
  if (method === 'Page.loadEventFired' && sessionId === pageSession) {
    void send(
      'Runtime.evaluate',
      {
        expression:
          "location.href.includes(':4200/sso') && document.getElementById('signin')?.click()",
      },
      sessionId,
    );
  }
}

chrome.stdio[4].on('data', (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\0')) >= 0) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    if (message.id) {
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    } else onEvent(message);
  }
});

const loaded = await send('Extensions.loadUnpacked', { path: resolve(extensionFolder) });
if (!loaded.result?.id) {
  console.error(`Chrome did not load the extension: ${loaded.error?.message ?? 'no answer'}`);
  process.exit(1);
}
extensionId = loaded.result.id;
await send('Target.setAutoAttach', {
  autoAttach: true,
  waitForDebuggerOnStart: true,
  flatten: true,
});
await new Promise((done) => setTimeout(done, 1000));
if (!pageSession) {
  console.error('Chrome opened no page to record.');
  process.exit(1);
}
await send('Page.navigate', { url }, pageSession);
await new Promise((done) => setTimeout(done, Number(wait)));
const manifest = JSON.parse(readFileSync(join(resolve(extensionFolder), 'manifest.json'), 'utf8'));
const extensions = [
  { id: extensionId, name: manifest.name, version: manifest.version, underTest: true },
];
writeFileSync(out, JSON.stringify({ events, sessions, extensions }, null, 1));
console.log(`${name}: ${events.length} events from ${Object.keys(sessions).length} sessions`);
const closed = new Promise((done) => chrome.once('exit', done));
await send('Browser.close');
await closed;
await stopLab();
// Chrome's helper processes can still be writing for a moment after it exits.
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(0);
