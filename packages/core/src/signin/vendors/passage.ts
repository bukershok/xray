import type { VendorFingerprint } from './types';

export const passage: VendorFingerprint = {
  id: 'passage',
  name: 'Passage by 1Password',
  signals: [
    { host: /^auth\.passage\.id$/ },
    // Hosted login pages: <app>.withpassage.com.
    { host: /^(?!www\.)[\w-]+\.withpassage\.com$/ },
  ],
};
