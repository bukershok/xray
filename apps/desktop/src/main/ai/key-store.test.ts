import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fileKeyStore, KeychainUnavailableError, type SecretBox } from './key-store';

const KEY = 'sk-ant-api03-test-key-9b8c7d6e';
const OWNER_ONLY = 0o600;
const PERMISSION_BITS = 0o777;

/** A stand-in for the system keychain: reverses the bytes, so the file never holds the key. */
function fakeBox(reEncrypt = false): SecretBox & { encrypted: number } {
  const box = {
    encrypted: 0,
    encrypt: (text: string) => {
      box.encrypted++;
      return Promise.resolve(Buffer.from(text, 'utf8').reverse());
    },
    decrypt: (data: Buffer) =>
      Promise.resolve({ text: Buffer.from(data).reverse().toString('utf8'), reEncrypt }),
  };
  return box;
}

const dirs: string[] = [];
function keyFile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'xray-ai-key-'));
  dirs.push(dir);
  return join(dir, 'claude-key.bin');
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('fileKeyStore', () => {
  it('has no key until one is saved', async () => {
    expect(await fileKeyStore(keyFile(), fakeBox()).get()).toBeUndefined();
  });

  it('saves the key encrypted, readable only by the owner, and reads it back', async () => {
    const file = keyFile();
    const store = fileKeyStore(file, fakeBox());
    await store.set(KEY);
    expect(readFileSync(file).toString('utf8')).not.toContain(KEY);
    if (process.platform !== 'win32') {
      expect(statSync(file).mode & PERMISSION_BITS).toBe(OWNER_ONLY);
    }
    expect(await store.get()).toBe(KEY);
  });

  it('removes the key', async () => {
    const store = fileKeyStore(keyFile(), fakeBox());
    await store.set(KEY);
    await store.remove();
    expect(await store.get()).toBeUndefined();
    await expect(store.remove()).resolves.toBeUndefined();
  });

  it('stores the key again when the keychain rotated its own key', async () => {
    const file = keyFile();
    await fileKeyStore(file, fakeBox()).set(KEY);
    const rotated = fakeBox(true);
    expect(await fileKeyStore(file, rotated).get()).toBe(KEY);
    expect(rotated.encrypted).toBe(1);
  });

  it('says what to do when the keychain cannot open the file, without the key', async () => {
    const file = keyFile();
    await fileKeyStore(file, fakeBox()).set(KEY);
    const broken: SecretBox = {
      encrypt: () => Promise.reject(new Error('locked')),
      decrypt: () => Promise.reject(new Error(`cannot open ${KEY}`)),
    };
    await expect(fileKeyStore(file, broken).get()).rejects.toThrow(
      'Remove the key in Settings and add it again.',
    );
    await expect(fileKeyStore(file, broken).get()).rejects.not.toThrow(KEY);
  });

  it('still knows a key is saved when it cannot be read, so Settings can remove it', async () => {
    const file = keyFile();
    await fileKeyStore(file, fakeBox()).set(KEY);
    const broken: SecretBox = {
      encrypt: () => Promise.reject(new Error('locked')),
      decrypt: () => Promise.reject(new Error('damaged')),
    };
    const store = fileKeyStore(file, broken);
    expect(await store.has()).toBe(true);
    await store.remove();
    expect(await store.has()).toBe(false);
  });

  it('passes on a missing keychain as it is, not as a damaged key', async () => {
    const file = keyFile();
    await fileKeyStore(file, fakeBox()).set(KEY);
    const noKeychain: SecretBox = {
      encrypt: () => Promise.reject(new KeychainUnavailableError('no keychain')),
      decrypt: () => Promise.reject(new KeychainUnavailableError('no keychain')),
    };
    await expect(fileKeyStore(file, noKeychain).get()).rejects.toThrow('no keychain');
  });
});
