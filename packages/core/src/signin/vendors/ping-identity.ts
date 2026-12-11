import type { VendorFingerprint } from './types';

export const pingIdentity: VendorFingerprint = {
  id: 'ping-identity',
  name: 'Ping Identity',
  signals: [
    { host: /^(?!www\.)([\w-]+\.)+pingone\.(com|eu|asia|ca|com\.au)$/ },
    // PingFederate runs on the customer's own domain.
    { path: /^\/as\/(authorization|token)\.oauth2$/ },
    { path: /^\/idp\/(SSO|startSSO)\.(saml2|ping)$/ },
  ],
};
