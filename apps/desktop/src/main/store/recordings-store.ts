import { existsSync, mkdirSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { recordingSchema, type Recording } from '@xray/core';
import type { RecordingSummary } from '../../shared/ipc';
import { open, seal } from './crypto';
import type { KeyProvider } from './key-provider';
import { summarize } from './summary';

const ID = /^[a-z0-9-]{1,64}$/;

const indexSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    startUrl: z.string(),
    host: z.string(),
    mode: z.enum(['normal', 'restricted']),
    startedAt: z.number(),
    durationMs: z.number(),
    stepCount: z.number(),
    requestCount: z.number(),
    status: z.enum(['problem', 'warning', 'ok']),
    headline: z.string(),
    imported: z.boolean(),
  }),
);

/** Encrypted recordings on disk, plus an encrypted index of their summaries. */
export class RecordingsStore {
  private readonly indexFile: string;
  /** Changes to the index run one after another, so two saves cannot drop each other's entry. */
  private indexQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly dir: string,
    private readonly keys: KeyProvider,
  ) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.indexFile = join(dir, 'index.xdat');
  }

  private fileFor(id: string): string {
    if (!ID.test(id)) throw new Error('Invalid recording id.');
    return join(this.dir, `${id}.xdat`);
  }

  async list(): Promise<RecordingSummary[]> {
    if (!existsSync(this.indexFile)) return [];
    const text = open(await this.keys.getKey(), await readFile(this.indexFile));
    const parsed = indexSchema.safeParse(JSON.parse(text));
    if (!parsed.success) {
      throw new Error('The list of recordings is damaged and could not be read.');
    }
    return parsed.data.sort((a, b) => b.startedAt - a.startedAt);
  }

  private updateIndex<T>(change: () => Promise<T>): Promise<T> {
    const next = this.indexQueue.then(change, change);
    this.indexQueue = next.catch(() => undefined);
    return next;
  }

  private async writeIndex(items: RecordingSummary[]): Promise<void> {
    const sealed = seal(await this.keys.getKey(), JSON.stringify(items));
    await writeFile(this.indexFile, sealed, { mode: 0o600 });
  }

  async save(recording: Recording): Promise<RecordingSummary> {
    const summary = summarize(recording);
    const sealed = seal(await this.keys.getKey(), JSON.stringify(recording));
    await writeFile(this.fileFor(recording.id), sealed, { mode: 0o600 });
    await this.updateIndex(async () => {
      const others = (await this.list()).filter((s) => s.id !== recording.id);
      await this.writeIndex([summary, ...others]);
    });
    return summary;
  }

  async load(id: string): Promise<Recording> {
    const text = open(await this.keys.getKey(), await readFile(this.fileFor(id)));
    const parsed = recordingSchema.safeParse(JSON.parse(text));
    if (!parsed.success) {
      throw new Error(
        'This recording is damaged or was made by a newer version of Xray. Update Xray, or delete the recording.',
      );
    }
    return parsed.data;
  }

  /**
   * Stores a freshly worked-out summary when it differs from the saved one, so the list stays
   * right after the checks improve. Returns true when it changed.
   */
  refreshSummary(summary: RecordingSummary): Promise<boolean> {
    return this.updateIndex(async () => {
      const items = await this.list();
      const old = items.find((s) => s.id === summary.id);
      if (!old || JSON.stringify(old) === JSON.stringify(summary)) return false;
      await this.writeIndex(items.map((s) => (s.id === summary.id ? summary : s)));
      return true;
    });
  }

  async rename(id: string, name: string): Promise<RecordingSummary> {
    return this.save({ ...(await this.load(id)), name });
  }

  async delete(id: string): Promise<void> {
    await rm(this.fileFor(id), { force: true });
    await this.updateIndex(async () =>
      this.writeIndex((await this.list()).filter((s) => s.id !== id)),
    );
  }
}
