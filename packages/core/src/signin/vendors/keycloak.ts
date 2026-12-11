import type { VendorFingerprint } from './types';

export const keycloak: VendorFingerprint = {
  id: 'keycloak',
  name: 'Keycloak',
  signals: [
    // Keycloak is self-hosted, so its paths and cookies are the clue, not a host.
    { path: /^(\/auth)?\/realms\/[^/]+\/(protocol\/(openid-connect|saml)|login-actions)(\/|$)/ },
    { cookie: /^(KEYCLOAK_IDENTITY|KEYCLOAK_SESSION)(_LEGACY)?$/ },
  ],
};
