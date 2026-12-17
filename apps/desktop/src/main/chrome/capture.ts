import {
  buildExchanges,
  buildRecording,
  buildStory,
  hostOf,
  pathOf,
  type RecordedExtension,
  type Recording,
  type SessionKind,
} from '@xray/core';
import type { LiveState } from '../../shared/ipc';
import type { ActiveCapture } from '../capture/active';
import type { ChromeRecorder } from './recorder';

const LIVE_INTERVAL_MS = 300;

export interface ChromeCaptureOptions {
  id: string;
  sessionKind: SessionKind;
  name: string | undefined;
  startUrl: string;
  browser: string;
  recorder: ChromeRecorder;
  now: () => number;
  /** The extensions that were in the browser, read when the recording stops. */
  extensions: () => RecordedExtension[];
  /** Closes what the session opened: Incognito windows, or the throwaway browser. */
  cleanUp: () => Promise<void>;
  onLive: (state: LiveState) => void;
}

/** One recording made in Chrome, of any of the three kinds. */
export class ChromeCapture implements ActiveCapture {
  private readonly startedAt: number;
  private readonly timer: NodeJS.Timeout;
  private dirty = true;
  private closed = false;

  constructor(private readonly options: ChromeCaptureOptions) {
    this.startedAt = options.now();
    this.timer = setInterval(() => this.pushLive(), LIVE_INTERVAL_MS);
  }

  markChanged(): void {
    this.dirty = true;
  }

  private meta() {
    const { id, startUrl, sessionKind, name, browser } = this.options;
    return {
      id,
      name:
        name?.trim() || `${hostOf(startUrl)}${pathOf(startUrl) === '/' ? '' : pathOf(startUrl)}`,
      startUrl,
      mode: 'normal' as const,
      startedAt: this.startedAt,
      endedAt: this.options.now(),
      browser,
      browserKind: 'chrome' as const,
      sessionKind,
    };
  }

  live(): LiveState {
    const { recorder, startUrl, sessionKind } = this.options;
    const { events, sessions } = recorder.capture();
    const exchanges = buildExchanges(events, sessions).filter((ex) => !ex.extension?.certain);
    const story = buildStory({
      ...this.meta(),
      format: 'xray.recording',
      version: 1,
      masked: false,
      exchanges,
      storage: [],
      downloads: [],
    });
    const tab = recorder.rootTab;
    return {
      active: !this.closed,
      mode: 'normal',
      browserKind: 'chrome',
      sessionKind,
      ended: recorder.ended || recorder.disconnected,
      url: tab?.url && tab.url !== 'about:blank' ? tab.url : startUrl,
      title: tab?.title ?? '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      requestCount: exchanges.length,
      startedAt: this.startedAt,
      steps: story.steps,
      blocked: [],
    };
  }

  private pushLive(): void {
    if (!this.dirty || this.closed) return;
    this.dirty = false;
    this.options.onLive(this.live());
  }

  /** Ends the recording and returns it. */
  async stop(): Promise<Recording> {
    const { recorder, extensions } = this.options;
    await recorder.stop();
    const recording = buildRecording(recorder.capture(), {
      ...this.meta(),
      extensions: extensions(),
    });
    await this.close();
    return recording;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    await this.options.recorder.stop();
    await this.options.cleanUp();
  }
}
