import type { VendorFingerprint } from './types';

export const duo: VendorFingerprint = {
  id: 'duo',
  name: 'Duo',
  signals: [{ host: /^(?!www\.)([\w-]+\.)+duosecurity\.com$/ }],
};
