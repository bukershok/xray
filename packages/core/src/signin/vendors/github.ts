import type { VendorFingerprint } from './types';

export const github: VendorFingerprint = {
  id: 'github',
  name: 'GitHub',
  // Only login paths: opening github.com is not a sign-in.
  signals: [
    { host: /^github\.com$/, path: /^\/(login(\/oauth\/(authorize|access_token))?|session)$/ },
  ],
};
