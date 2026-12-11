import type { VendorFingerprint } from './types';

export const google: VendorFingerprint = {
  id: 'google',
  name: 'Google',
  signals: [
    { host: /^accounts\.google\.com$/ },
    { host: /^oauth2\.googleapis\.com$/ },
    { host: /^www\.googleapis\.com$/, path: /^\/oauth2\// },
  ],
};
