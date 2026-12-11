import type { VendorFingerprint } from './types';

export const auth0: VendorFingerprint = {
  id: 'auth0',
  name: 'Auth0',
  signals: [
    // A tenant or CDN subdomain; www.auth0.com is only the vendor's own website.
    { host: /^(?!www\.)([\w-]+\.)+auth0\.com$/ },
    { cookie: /^(auth0|auth0_compat|auth0-mf|auth0-mf_compat)$/ },
    // Universal Login pages and the classic login endpoint, also on custom domains.
    { path: /^\/(u\/(login|signup|mfa-[\w-]+-challenge)(\/[\w-]+)?|usernamepassword\/login)$/ },
  ],
};
