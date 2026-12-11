import type { VendorFingerprint } from './types';

export const onelogin: VendorFingerprint = {
  id: 'onelogin',
  name: 'OneLogin',
  signals: [
    { host: /^(?!www\.)([\w-]+\.)+onelogin\.com$/ },
    { path: /^\/trust\/saml2\/http-(post|redirect)\/sso\// },
  ],
};
