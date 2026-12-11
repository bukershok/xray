import type { VendorFingerprint } from './types';

export const descope: VendorFingerprint = {
  id: 'descope',
  name: 'Descope',
  signals: [{ host: /^(?!www\.)([\w-]+\.)+descope\.(com|io)$/ }],
};
