import type { VendorFingerprint } from './types';

export const facebook: VendorFingerprint = {
  id: 'facebook',
  name: 'Facebook (Meta)',
  // Only login paths: the Facebook pixel and share buttons also load from facebook.com.
  signals: [
    { host: /(^|\.)facebook\.com$/, path: /^(\/v\d+\.\d+)?\/dialog\/oauth/ },
    { host: /^graph\.facebook\.com$/, path: /\/oauth\/access_token$/ },
    { host: /(^|\.)facebook\.com$/, path: /^\/login(\.php)?$/ },
  ],
};
