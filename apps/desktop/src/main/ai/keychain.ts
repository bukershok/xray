import { safeStorage } from 'electron';
import { KeychainUnavailableError, type SecretBox } from './key-store';

const NO_KEYCHAIN =
  'The system keychain is not available, so Xray cannot save your Claude key safely. ' +
  'On Linux, install and unlock a keyring such as GNOME Keyring or KWallet, then restart Xray.';

async function assertKeychain(): Promise<void> {
  // On Linux without a keyring, Electron falls back to a fixed built-in password. Refuse it.
  const weakLinux =
    process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text';
  if (weakLinux || !(await safeStorage.isAsyncEncryptionAvailable()))
    throw new KeychainUnavailableError(NO_KEYCHAIN);
}

/** The system keychain (Keychain on macOS, DPAPI on Windows, the secret service on Linux). */
export function keychainBox(): SecretBox {
  return {
    async encrypt(text) {
      await assertKeychain();
      return safeStorage.encryptStringAsync(text);
    },
    async decrypt(data) {
      await assertKeychain();
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(data);
      return { text: result, reEncrypt: shouldReEncrypt };
    },
  };
}
