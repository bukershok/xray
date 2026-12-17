import { z } from 'zod';
import type { ChromeClient } from './client';
import { launchChrome, type RunningChrome, type Spawn } from './launch';
import type { PipeEvent } from './messages';
import { isWebPage, targetEventSchema, targetGoneSchema, type TargetInfo } from './targets';

const versionSchema = z.object({ product: z.string() });
const targetsSchema = z.object({ targetInfos: z.array(z.unknown()) });

export interface BrowserDeps {
  spawn: Spawn;
  executable: string;
  profileDir: string;
}

/**
 * The Xray browser: the installed Chrome with a profile folder of its own. While no recording
 * runs, Xray only asks Chrome for its list of tabs. It attaches to nothing and reads no page.
 */
export class XrayBrowser {
  private running: RunningChrome | undefined;
  private readonly targets = new Map<string, TargetInfo>();
  private defaultContext: string | undefined;
  private product = 'Google Chrome';

  constructor(
    readonly deps: BrowserDeps,
    private readonly onChange: () => void,
  ) {}

  get isRunning(): boolean {
    return !!this.running;
  }

  /** e.g. "Google Chrome 159.0.8154.60" */
  get version(): string {
    return this.product;
  }

  get client(): ChromeClient {
    if (!this.running) throw new Error('The Xray browser is not open.');
    return this.running.client;
  }

  /** Starts Chrome if it is not running yet. */
  async open(options: { hideAutomation: boolean; headless?: boolean }): Promise<void> {
    if (this.running) return;
    const running = launchChrome(
      { executable: this.deps.executable, profileDir: this.deps.profileDir, ...options },
      this.deps.spawn,
    );
    this.running = running;
    running.client.onEvent((event) => this.onEvent(event));
    void running.exited.then(() => {
      if (this.running !== running) return;
      this.running = undefined;
      this.targets.clear();
      this.defaultContext = undefined;
      this.onChange();
    });
    const version = versionSchema.safeParse(await running.client.send('Browser.getVersion'));
    if (version.success) this.product = version.data.product.replace(/^Chrome\//, 'Google Chrome ');
    await running.client.send('Target.setDiscoverTargets', { discover: true });
    const known = targetsSchema.parse(await running.client.send('Target.getTargets'));
    for (const info of known.targetInfos) this.remember({ targetInfo: info });
    this.onChange();
  }

  /** Normal tabs that show a web page. These can be recorded as "My session". */
  webTabs(): TargetInfo[] {
    return [...this.targets.values()].filter(
      (t) => isWebPage(t) && t.browserContextId === this.defaultContext,
    );
  }

  /** Tabs of Incognito windows. */
  privateTabs(): TargetInfo[] {
    return [...this.targets.values()].filter((t) => t.type === 'page' && this.isPrivate(t));
  }

  /** True for a tab of an Incognito window. Chrome starts with normal windows only. */
  isPrivate(info: TargetInfo): boolean {
    return (
      !!this.defaultContext &&
      !!info.browserContextId &&
      info.browserContextId !== this.defaultContext
    );
  }

  async close(): Promise<void> {
    await this.running?.close();
  }

  private remember(params: unknown): void {
    const parsed = targetEventSchema.safeParse(params);
    if (!parsed.success || parsed.data.targetInfo.type !== 'page') return;
    const info = parsed.data.targetInfo;
    // The first window Chrome opens is a normal one: its context is the not-private one.
    this.defaultContext ??= info.browserContextId;
    this.targets.set(info.targetId, info);
  }

  private onEvent(event: PipeEvent): void {
    if (event.sessionId) return;
    if (event.method === 'Target.targetCreated' || event.method === 'Target.targetInfoChanged') {
      this.remember(event.params);
      this.onChange();
    } else if (event.method === 'Target.targetDestroyed') {
      const gone = targetGoneSchema.safeParse(event.params);
      if (gone.success && this.targets.delete(gone.data.targetId)) this.onChange();
    }
  }
}
