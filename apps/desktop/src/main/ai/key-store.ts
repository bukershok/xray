import { access, readFile, rm, writeFile } from 'node:fs/promises';

/** Encrypts small text with the system keychain. Passed in, so tests need no keychain. */
export interface SecretBox {
  encrypt(text: string): Promise<Buffer>;
  /** reEncrypt: the keychain rotated its own key, so the file should be written again. */
  decrypt(data: Buffer): Promise<{ text: string; reEncrypt: boolean }>;
}

/** Holds the person's Claude API key. The key never leaves the main process. */
export interface KeyStore {
  /** A key is saved, even if it cannot be read now. Settings use this, so a bad key can be removed. */
  has(): Promise<boolean>;
  get(): Promise<string | undefined>;
  set(key: string): Promise<void>;
  remove(): Promise<void>;
}

/** The keychain itself is missing or locked: a different problem from a damaged key file. */
export class KeychainUnavailableError extends Error {}

const UNREADABLE =
  'Xray could not read your saved Claude key. Remove the key in Settings and add it again.';
/** Only the person who runs Xray may read the file. */
const OWNER_ONLY = 0o600;

async function readIfPresent(file: string): Promise<Buffer | undefined> {
  try {
    return await readFile(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
}

async function decryptKey(file: string, data: Buffer, box: SecretBox): Promise<string> {
  let opened: { text: string; reEncrypt: boolean };
  try {
    opened = await box.decrypt(data);
  } catch (e) {
    if (e instanceof KeychainUnavailableError) throw e;
    // The keychain's own message can name the file or the account; show a plain one instead.
    // Only the message reaches the window; the cause stays in the main process for debugging.
    throw new Error(UNREADABLE, { cause: e });
  }
  if (opened.reEncrypt) {
    await writeFile(file, await box.encrypt(opened.text), { mode: OWNER_ONLY });
  }
  return opened.text;
}

/** Keeps the key in one file, encrypted by the system keychain. */
export function fileKeyStore(file: string, box: SecretBox): KeyStore {
  return {
    async has() {
      try {
        await access(file);
        return true;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
        throw e;
      }
    },
    async get() {
      const data = await readIfPresent(file);
      return data ? decryptKey(file, data, box) : undefined;
    },
    async set(key) {
      await writeFile(file, await box.encrypt(key), { mode: OWNER_ONLY });
    },
    async remove() {
      await rm(file, { force: true });
    },
  };
}

/** For automated tests only: the key lives in memory, so the real keychain is never touched. */
export function memoryKeyStore(): KeyStore {
  let key: string | undefined;
  return {
    has: () => Promise.resolve(key !== undefined),
    get: () => Promise.resolve(key),
    set: (value) => {
      key = value;
      return Promise.resolve();
    },
    remove: () => {
      key = undefined;
      return Promise.resolve();
    },
  };
}
