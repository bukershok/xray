import type { VendorFingerprint } from './types';

export const apple: VendorFingerprint = {
  id: 'apple',
  name: 'Apple',
  signals: [{ host: /^(appleid|idmsa)\.apple\.com$/ }],
};
