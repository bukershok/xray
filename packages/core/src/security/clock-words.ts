// Plain words for the session clock. Node-free: the app's window shows these too.
import type { ClockItem, ClockKind } from './types';

export const CLOCK_KIND_LABEL: Record<ClockKind, string> = {
  'login-cookie': 'Login cookie',
  'access-token': 'Access token',
  'id-token': 'ID token',
  'refresh-token': 'Refresh token',
  token: 'Token',
  'saml-assertion': 'SAML assertion',
};

/** The kind and the name together, e.g. "Login cookie sid" or "SAML assertion from <issuer>". */
export function clockItemTitle(i: Pick<ClockItem, 'kind' | 'name'>): string {
  return `${CLOCK_KIND_LABEL[i.kind]} ${i.name}`.trim();
}
