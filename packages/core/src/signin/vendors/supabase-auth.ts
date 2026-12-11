import type { VendorFingerprint } from './types';

export const supabaseAuth: VendorFingerprint = {
  id: 'supabase-auth',
  name: 'Supabase Auth',
  signals: [
    { host: /\.supabase\.(co|in)$/, path: /^\/auth\/v1\// },
    { cookie: /^sb-[a-z0-9]+-auth-token(\.\d+)?$/ },
  ],
};
