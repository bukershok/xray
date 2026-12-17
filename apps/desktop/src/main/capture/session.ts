import { randomUUID } from 'node:crypto';
import { session as electronSession, WebContentsView, type BrowserWindow } from 'electron';
import {
  buildExchanges,
  buildRecording,
  buildStory,
  hostOf,
  pathOf,
  type Download,
  type RawEvent,
  type Recording,
  type RecordingMode,
} from '@xray/core';
import type { LiveState } from '../../shared/ipc';
import type { ActiveCapture } from './active';
import { certificateWatcher } from './certificates';
import { hardenContents, hardenSession } from './harden';

const LIVE_INTERVAL_MS = 300;
const MAX_EVENTS = 200_000;

/**
 * One recording: a fresh in-memory browser session shown in a view inside the app window,
 * with the DevTools protocol attached before the first page loads.
 */
export class CaptureSession implements ActiveCapture {
  readonly id = randomUUID();
  private readonly events: RawEvent[] = [];
  private readonly downloads: Download[] = [];
  private readonly blocked: string[] = [];
  private readonly view: WebContentsView;
  private readonly startedAt = Date.now();
  private liveTimer: NodeJS.Timeout | undefined;
  private dirty = true;
  private closed = false;

  private constructor(
    private readonly win: BrowserWindow,
    readonly startUrl: string,
    readonly mode: RecordingMode,
    private readonly name: string | undefined,
    private readonly onLive: (state: LiveState) => void,
  ) {
    const partition = `xray-${this.id}`; // no "persist:" prefix, so nothing is written to disk
    const ses = electronSession.fromPartition(partition, { cache: false });
    const hooks = {
      onDownload: (d: Download) => this.downloads.push(d),
      onBlocked: (text: string) => {
        this.blocked.push(text);
        this.dirty = true;
      },
    };
    hardenSession(ses, mode, hooks);
    this.view = new WebContentsView({
      webPreferences: {
        partition,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        spellcheck: false,
      },
    });
    hardenContents(this.view.webContents, hooks);
    this.view.setVisible(false);
    win.contentView.addChildView(this.view);
  }

  static async start(
    win: BrowserWindow,
    input: { url: string; mode: RecordingMode; name?: string },
    onLive: (state: LiveState) => void,
  ): Promise<CaptureSession> {
    const s = new CaptureSession(win, input.url, input.mode, input.name, onLive);
    await s.attach();
    void s.view.webContents.loadURL(input.url).catch(() => {
      // Navigation errors show up in the recording itself.
    });
    s.liveTimer = setInterval(() => s.pushLive(), LIVE_INTERVAL_MS);
    return s;
  }

  private async attach(): Promise<void> {
    const wc = this.view.webContents;
    // The protocol answers only once a document exists, so start from a blank page.
    await wc.loadURL('about:blank');
    wc.debugger.attach('1.3');
    const watchCertificates = certificateWatcher(
      (origin) => wc.debugger.sendCommand('Network.getCertificate', { origin }),
      (event) => this.record(event),
      Date.now,
    );
    wc.debugger.on('message', (_event, method, params: Record<string, unknown>) => {
      this.record({ t: Date.now(), method, params });
      watchCertificates(method, params);
    });
    await wc.debugger.sendCommand('Network.enable', { maxPostDataSize: 65536 });
    await wc.debugger.sendCommand('Page.enable');
    await wc.debugger.sendCommand('DOMStorage.enable');
    for (const e of [
      'did-start-loading',
      'did-stop-loading',
      'page-title-updated',
      'did-navigate',
      'did-navigate-in-page',
    ]) {
      wc.on(e as 'did-start-loading', () => {
        this.dirty = true;
      });
    }
  }

  /** Adds one event, unless the recording has ended or is full. */
  private record(event: RawEvent): void {
    if (this.closed || this.events.length >= MAX_EVENTS) return;
    this.events.push(event);
    this.dirty = true;
  }

  live(): LiveState {
    const wc = this.view.webContents;
    const exchanges = buildExchanges(this.events);
    const story = buildStory({
      format: 'xray.recording',
      version: 1,
      id: this.id,
      name: '',
      startUrl: this.startUrl,
      mode: this.mode,
      startedAt: this.startedAt,
      endedAt: Date.now(),
      browser: '',
      masked: false,
      exchanges,
      storage: [],
      downloads: [],
    });
    const url = wc.isDestroyed() ? this.startUrl : wc.getURL();
    return {
      active: !this.closed,
      mode: this.mode,
      browserKind: 'built-in',
      url: url === 'about:blank' ? this.startUrl : url,
      title: wc.isDestroyed() ? '' : wc.getTitle(),
      loading: !wc.isDestroyed() && wc.isLoading(),
      canGoBack: !wc.isDestroyed() && wc.navigationHistory.canGoBack(),
      canGoForward: !wc.isDestroyed() && wc.navigationHistory.canGoForward(),
      requestCount: exchanges.length,
      startedAt: this.startedAt,
      steps: story.steps,
      blocked: [...this.blocked],
    };
  }

  private pushLive(): void {
    if (!this.dirty || this.closed) return;
    this.dirty = false;
    this.onLive(this.live());
  }

  setBounds(bounds: { x: number; y: number; width: number; height: number } | null): void {
    if (this.closed) return;
    if (!bounds || bounds.width < 10 || bounds.height < 10) {
      this.view.setVisible(false);
      return;
    }
    this.view.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    });
    this.view.setVisible(true);
  }

  navigate(url: string): void {
    // loadURL rejects when a redirect or a click replaces the load (ERR_ABORTED). That is normal,
    // and real failures are already captured from the debugger and shown in the story.
    void this.view.webContents.loadURL(url).catch(() => undefined);
  }

  back(): void {
    if (this.view.webContents.navigationHistory.canGoBack())
      this.view.webContents.navigationHistory.goBack();
  }

  forward(): void {
    if (this.view.webContents.navigationHistory.canGoForward())
      this.view.webContents.navigationHistory.goForward();
  }

  reload(): void {
    this.view.webContents.reload();
  }

  /** Ends the recording and returns it. The browser session and its data are destroyed. */
  async stop(): Promise<Recording> {
    const recording = buildRecording(
      { events: this.events },
      {
        id: this.id,
        name:
          this.name?.trim() ||
          `${hostOf(this.startUrl)}${pathOf(this.startUrl) === '/' ? '' : pathOf(this.startUrl)}`,
        startUrl: this.startUrl,
        mode: this.mode,
        startedAt: this.startedAt,
        endedAt: Date.now(),
        browser: `Chromium ${process.versions.chrome}`,
        downloads: this.downloads,
      },
    );
    await this.close();
    return recording;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.liveTimer);
    const wc = this.view.webContents;
    const ses = wc.session;
    try {
      if (wc.debugger.isAttached()) wc.debugger.detach();
    } catch {
      // Already detached when the page crashed or closed.
    }
    this.win.contentView.removeChildView(this.view);
    wc.close();
    await ses.clearStorageData();
    await ses.clearCache();
  }
}
