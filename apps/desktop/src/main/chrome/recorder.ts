import type { RawCapture, RawEvent, RawSession } from '@xray/core';
import { certificateWatcher } from '../capture/certificates';
import type { ChromeClient } from './client';
import { MAX_EVENTS, MAX_POST_DATA_BYTES } from './limits';
import type { PipeEvent } from './messages';
import {
  attachedSchema,
  detachedSchema,
  extensionIdOf,
  targetEventSchema,
  targetGoneSchema,
  type TargetInfo,
} from './targets';

/** What a recording covers. */
export interface RecordScope {
  /** True for a tab to record from the start. Tabs that a recorded tab opens are added. */
  isRoot(info: TargetInfo): boolean;
  /**
   * Set for an extension under test: its background is recorded too, and Chrome is asked for
   * whole call stacks, so each request can be pinned on the page or on the extension.
   */
  extensionUnderTest?: () => string | undefined;
}

/**
 * Only these events are kept. Runtime events are never kept: they carry what pages write to the
 * console.
 */
const KEPT_EVENT = /^(Network|DOMStorage)\./;
const AUTO_ATTACH = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true };

/**
 * Records chosen tabs of one Chrome. While it runs, Chrome holds each new tab for a moment and
 * tells Xray, so a window that a recorded tab opens (a sign-in popup) is recorded from its first
 * request. Every other tab is let go at once, with nothing read from it.
 */
export class ChromeRecorder {
  private readonly events: RawEvent[] = [];
  private readonly sessions: Record<string, RawSession> = {};
  /** Recorded tabs by target id, with the session of each. */
  private readonly tabs = new Map<string, string>();
  /** Workers of extensions that were held before the extension under test was known. */
  private readonly heldWorkers: Array<{ sessionId: string; info: TargetInfo }> = [];
  private readonly stopListening: () => void;
  private readonly watchCertificates: (method: string, params: unknown) => void;
  private certificateSession: string | undefined;
  private root: TargetInfo | undefined;
  private stopped = false;
  private rootSeen: () => void = () => undefined;
  /** Settles when the first tab of the recording is attached. */
  readonly rootReady = new Promise<void>((resolve) => {
    this.rootSeen = resolve;
  });
  /** Set when the first recorded tab was closed, or Chrome itself. */
  ended = false;

  constructor(
    private readonly client: ChromeClient,
    private readonly scope: RecordScope,
    private readonly now: () => number,
    private readonly onChange: () => void,
  ) {
    this.watchCertificates = certificateWatcher(
      (origin) => client.send('Network.getCertificate', { origin }, this.certificateSession),
      (event) => this.keep(event),
      now,
    );
    this.stopListening = client.onEvent((event) => this.onEvent(event));
  }

  /** Starts to record. Tabs that are already open and in scope are recorded as they are. */
  async start(): Promise<void> {
    const types = this.scope.extensionUnderTest ? ['page', 'service_worker'] : ['page'];
    await this.client.send('Target.setAutoAttach', {
      ...AUTO_ATTACH,
      filter: types.map((type) => ({ type })),
    });
  }

  /** True when Chrome itself is gone. What was recorded so far can still be saved. */
  get disconnected(): boolean {
    return this.client.closed;
  }

  get rootTab(): TargetInfo | undefined {
    return this.root;
  }

  get rootSession(): string | undefined {
    return this.root && this.tabs.get(this.root.targetId);
  }

  capture(): RawCapture {
    return { events: this.events, sessions: this.sessions };
  }

  /** Lets go of workers that were held until the extension under test got its id. */
  releaseHeldWorkers(): void {
    for (const { sessionId, info } of this.heldWorkers.splice(0)) this.onWorker(sessionId, info);
  }

  /** Stops recording and lets go of every tab. Safe to call when Chrome is already gone. */
  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    this.stopListening();
    if (this.client.closed) return;
    const quiet = (p: Promise<unknown>) => p.catch(() => undefined);
    await quiet(this.client.send('Target.setAutoAttach', { autoAttach: false, flatten: true }));
    await Promise.all(
      Object.keys(this.sessions).map((sessionId) =>
        quiet(this.client.send('Target.detachFromTarget', { sessionId })),
      ),
    );
  }

  private keep(event: RawEvent): void {
    if (this.stopped || this.events.length >= MAX_EVENTS) return;
    this.events.push(event);
    this.onChange();
  }

  private onEvent(event: PipeEvent): void {
    switch (event.method) {
      case 'Target.attachedToTarget':
        return this.onAttached(event);
      case 'Target.detachedFromTarget': {
        const gone = detachedSchema.safeParse(event.params);
        if (gone.success && gone.data.sessionId === this.rootSession) this.end();
        return;
      }
      case 'Target.targetDestroyed': {
        const gone = targetGoneSchema.safeParse(event.params);
        if (gone.success && gone.data.targetId === this.root?.targetId) this.end();
        return;
      }
      case 'Target.targetInfoChanged': {
        const changed = targetEventSchema.safeParse(event.params);
        if (changed.success && changed.data.targetInfo.targetId === this.root?.targetId) {
          this.root = changed.data.targetInfo;
          this.onChange();
        }
        return;
      }
    }
    if (!event.sessionId || !(event.sessionId in this.sessions)) return;
    if (!KEPT_EVENT.test(event.method)) return;
    this.keep({
      t: this.now(),
      method: event.method,
      params: event.params,
      session: event.sessionId,
    });
    this.certificateSession = event.sessionId;
    this.watchCertificates(event.method, event.params);
  }

  private end(): void {
    this.ended = true;
    this.onChange();
  }

  private onAttached(event: PipeEvent): void {
    const attached = attachedSchema.safeParse(event.params);
    if (!attached.success) return;
    const { sessionId, targetInfo: info } = attached.data;
    // A frame or worker of a tab that is recorded: it belongs to the recording.
    if (event.sessionId && event.sessionId in this.sessions) return this.onChild(sessionId, info);
    if (event.sessionId) return this.letGo(sessionId);
    if (info.type === 'service_worker') return this.onWorker(sessionId, info);
    if (info.type !== 'page') return this.letGo(sessionId);
    const openedByRecorded = !!info.openerId && this.tabs.has(info.openerId);
    if (!this.scope.isRoot(info) && !openedByRecorded) return this.letGo(sessionId);
    this.root ??= info;
    this.tabs.set(info.targetId, sessionId);
    this.recordPage(sessionId, info);
    this.rootSeen();
  }

  /** A background worker of an extension: recorded only for the extension under test. */
  private onWorker(sessionId: string, info: TargetInfo): void {
    const underTest = this.scope.extensionUnderTest?.();
    const owner = extensionIdOf(info.url);
    if (owner && this.scope.extensionUnderTest && !underTest) {
      this.heldWorkers.push({ sessionId, info });
      return;
    }
    if (!owner || owner !== underTest) return this.letGo(sessionId);
    this.sessions[sessionId] = { extensionId: owner };
    this.run(sessionId, [['Network.enable', { maxPostDataSize: MAX_POST_DATA_BYTES }]]);
  }

  private recordPage(sessionId: string, info: TargetInfo): void {
    const fullStacks = !!this.scope.extensionUnderTest;
    const owner = extensionIdOf(info.url);
    // A page of the extension under test itself (its popup or options page) is its own traffic.
    this.sessions[sessionId] =
      owner && owner === this.scope.extensionUnderTest?.()
        ? { extensionId: owner }
        : { ...(fullStacks ? { fullStacks } : {}) };
    this.run(sessionId, [
      ['Network.enable', { maxPostDataSize: MAX_POST_DATA_BYTES }],
      ['DOMStorage.enable', {}],
      // Whole call stacks need the Runtime domain. Its own events are dropped, never kept.
      ...(fullStacks ? ([['Runtime.enable', {}]] as const) : []),
      // Frames from other sites and workers get their own session: ask for those too.
      ['Target.setAutoAttach', AUTO_ATTACH],
    ]);
  }

  private onChild(sessionId: string, info: TargetInfo): void {
    if (info.type === 'iframe' || info.type === 'page') return this.recordPage(sessionId, info);
    this.sessions[sessionId] = {};
    this.run(sessionId, [['Network.enable', { maxPostDataSize: MAX_POST_DATA_BYTES }]]);
  }

  /** Sends the set-up commands in order, then lets the target run. */
  private run(
    sessionId: string,
    commands: ReadonlyArray<readonly [string, Record<string, unknown>]>,
  ): void {
    const all = [...commands, ['Runtime.runIfWaitingForDebugger', {}] as const];
    // Sent without waiting between them: Chrome handles the commands of one session in order.
    for (const [method, params] of all) {
      // A target can close at any moment; its commands then fail, and that is fine.
      this.client.send(method, params, sessionId).catch(() => undefined);
    }
    this.onChange();
  }

  /** A tab that is not part of the recording: let it run and detach, with nothing enabled. */
  private letGo(sessionId: string): void {
    this.client.send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => undefined);
    this.client.send('Target.detachFromTarget', { sessionId }).catch(() => undefined);
  }
}
