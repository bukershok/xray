import type { VendorFingerprint } from './types';

export const awsCognito: VendorFingerprint = {
  id: 'aws-cognito',
  name: 'AWS Cognito',
  signals: [
    // Hosted UI (prefix.auth.region.amazoncognito.com) and the user pool API.
    { host: /\.auth\.[a-z0-9-]+\.amazoncognito\.com$/ },
    { host: /^cognito-idp\.[a-z0-9-]+\.amazonaws\.com$/ },
  ],
};
