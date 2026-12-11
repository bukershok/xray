import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadFixture } from '../../../../../packages/core/test/fixtures';
import { RecordingsStore } from './recordings-store';

const dirs: string[] = [];
function newStore() {
  const dir = mkdtempSync(join(tmpdir(), 'xray-store-'));
  dirs.push(dir);
  const key = randomBytes(32);
  return { dir, store: new RecordingsStore(dir, { getKey: () => Promise.resolve(key) }) };
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('RecordingsStore', () => {
  it('stores recordings encrypted and reads them back', async () => {
    const { dir, store } = newStore();
    const planted = 'planted-cookie-value-7c1f2a9e4b';
    const recording = loadFixture('saml-loop-staging');
    const first = recording.exchanges[0]!;
    const withPlanted = {
      ...recording,
      exchanges: [
        { ...first, requestHeaders: { ...first.requestHeaders, cookie: `sid=${planted}` } },
        ...recording.exchanges.slice(1),
      ],
    };
    await store.save(withPlanted);
    expect((await store.load(recording.id)).exchanges).toHaveLength(recording.exchanges.length);
    for (const file of readdirSync(dir)) {
      expect(readFileSync(join(dir, file)).toString('latin1')).not.toContain(planted);
    }
  });

  it('refreshes a stale summary only when it changed', async () => {
    const { store } = newStore();
    const recording = loadFixture('saml-loop-staging');
    const saved = await store.save(recording);

    expect(await store.refreshSummary(saved)).toBe(false);
    const better = { ...saved, status: 'warning' as const, headline: 'Checks improved' };
    expect(await store.refreshSummary(better)).toBe(true);
    expect((await store.list())[0]).toEqual(better);
    expect(await store.refreshSummary({ ...better, id: 'not-stored' })).toBe(false);
  });

  it('keeps every entry when saves and refreshes happen at once', async () => {
    const { store } = newStore();
    const a = loadFixture('saml-loop-staging');
    const b = { ...loadFixture('saml-prod-working'), id: 'second-recording' };
    const saved = await store.save(a);
    await Promise.all([store.save(b), store.refreshSummary({ ...saved, headline: 'New' })]);
    expect((await store.list()).map((s) => s.id).sort()).toEqual([a.id, b.id].sort());
  });
});
