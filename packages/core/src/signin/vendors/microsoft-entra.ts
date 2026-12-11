import type { VendorFingerprint } from './types';

export const microsoftEntra: VendorFingerprint = {
  id: 'microsoft-entra',
  name: 'Microsoft Entra ID',
  signals: [
    {
      host: /^login\.(microsoftonline\.(com|us|de)|microsoft\.com|live\.com|windows\.net|partner\.microsoftonline\.cn)$/,
    },
    // Entra External ID and the older Azure AD B2C run on their own domains.
    { host: /(^|\.)(b2clogin|ciamlogin)\.com$/ },
    { cookie: /^ESTSAUTH(PERSISTENT|LIGHT)?$/ },
  ],
};
