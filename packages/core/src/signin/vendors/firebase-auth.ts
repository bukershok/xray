import type { VendorFingerprint } from './types';

export const firebaseAuth: VendorFingerprint = {
  id: 'firebase-auth',
  name: 'Firebase Auth',
  signals: [
    { host: /^(identitytoolkit|securetoken)\.googleapis\.com$/ },
    // The sign-in helper page every Firebase project serves.
    { path: /^\/__\/auth\/(handler|iframe)$/ },
  ],
};
