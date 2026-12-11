import type { VendorFingerprint } from './types';

export const okta: VendorFingerprint = {
  id: 'okta',
  name: 'Okta',
  signals: [
    { host: /^(?!www\.)([\w-]+\.)+(okta|oktapreview|okta-emea|okta-gov)\.com$/ },
    // Custom domains keep Okta's paths: authorization servers, app SAML links, the IDX API.
    { path: /^\/oauth2\/(default|aus\w+)\/v1\/(authorize|token)$/ },
    { path: /^\/app\/[^/]+\/[^/]+\/sso\/saml$/ },
    { path: /^\/idp\/idx\// },
    { cookie: /^okta-oauth-(state|nonce|redirect-params)$/ },
  ],
};
