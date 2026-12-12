import type { VendorFingerprint } from './types';

export const descope: VendorFingerprint = {
  id: 'descope',
  name: 'Descope',
  signals: [
    { host: /^(?!www\.)([\w-]+\.)+descope\.(com|io)$/ },
    // Passkey calls keep Descope's paths on a custom domain.
    { path: /^\/v1\/auth\/webauthn\/(signup|signin|signup-in|update)\/(start|finish)$/ },
  ],
};
