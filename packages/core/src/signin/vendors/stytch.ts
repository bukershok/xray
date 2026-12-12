import type { VendorFingerprint } from './types';

export const stytch: VendorFingerprint = {
  id: 'stytch',
  name: 'Stytch',
  signals: [
    { host: /^(api|test)\.stytch\.com$/ },
    // The browser SDK's passkey calls, also through a custom domain.
    { path: /^\/sdk\/v1\/webauthn\// },
  ],
};
