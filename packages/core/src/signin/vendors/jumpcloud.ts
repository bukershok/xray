import type { VendorFingerprint } from './types';

export const jumpcloud: VendorFingerprint = {
  id: 'jumpcloud',
  name: 'JumpCloud',
  signals: [{ host: /^(?!www\.)([\w-]+\.)+jumpcloud\.com$/ }],
};
