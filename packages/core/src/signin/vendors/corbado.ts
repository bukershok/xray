import type { VendorFingerprint } from './types';

export const corbado: VendorFingerprint = {
  id: 'corbado',
  name: 'Corbado',
  // The Frontend API runs on a subdomain per project: <project>.frontendapi.corbado.io.
  signals: [{ host: /^[\w-]+\.frontendapi\.(cloud\.)?corbado\.io$/ }],
};
