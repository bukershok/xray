import type { VendorFingerprint } from './types';

export const hanko: VendorFingerprint = {
  id: 'hanko',
  name: 'Hanko',
  signals: [
    // The Passkey API (passkeys.hanko.io) and Hanko Cloud projects (<project>.hanko.io).
    { host: /^(?!www\.|docs\.)([\w-]+\.)+hanko\.io$/ },
  ],
};
