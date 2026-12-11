import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { safeStorage } from 'electron';

/** Supplies the key that encrypts recordings on disk. */
export interface KeyProvider {
  getKey(): Promise<Buffer>;
}

const NO_KEYCHAIN =
  'The system keychain is not available, so Xray cannot store recordings safely. ' +
  'On Linux, install and unlock a keyring such as GNOME Keyring or KWallet, then restart Xray.';

async function loadOrCreateKey(keyFile: string): Promise<Buffer> {
  // On Linux without a keyring, Electron falls back to a fixed built-in password. Refuse it.
  const weakLinux =
    process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text';
  if (weakLinux || !(await safeStorage.isAsyncEncryptionAvailable())) throw new Error(NO_KEYCHAIN);

  if (!existsSync(keyFile)) {
    const key = randomBytes(32);
    await writeFile(keyFile, await safeStorage.encryptStringAsync(key.toString('base64')), {
      mode: 0o600,
    });
    return key;
  }
  const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(await readFile(keyFile));
  // The keychain rotated its own key: store ours again under the new one.
  if (shouldReEncrypt) {
    await writeFile(keyFile, await safeStorage.encryptStringAsync(result), { mode: 0o600 });
  }
  return Buffer.from(result, 'base64');
}

/**
 * Keeps a random data key on disk, encrypted with the operating system keychain
 * (Keychain on macOS, DPAPI on Windows, the secret service on Linux).
 */
export function keychainKeyProvider(keyFile: string): KeyProvider {
  let key: Promise<Buffer> | undefined;
  return {
    getKey() {
      key ??= loadOrCreateKey(keyFile).catch((e: unknown) => {
        key = undefined; // try again next time, for example after the keyring is unlocked
        throw e;
      });
      return key;
    },
  };
}

/** For automated tests only: a fixed key held in memory, so no keychain prompt appears. */
export function testKeyProvider(): KeyProvider {
  const key = Buffer.alloc(32, 7);
  return { getKey: () => Promise.resolve(key) };
}
