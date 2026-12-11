import type { VendorFingerprint } from './types';

export const clerk: VendorFingerprint = {
  id: 'clerk',
  name: 'Clerk',
  signals: [
    { host: /(^|\.)accounts\.dev$/ },
    // Production apps use a "clerk." subdomain of their own domain for the Frontend API.
    { host: /^clerk\./, path: /^\/v1\// },
    { cookie: /^(__client_uat|__clerk_db_jwt)(_[\w-]+)?$/ },
  ],
};
