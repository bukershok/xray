import type { Exchange } from '../model';
import { parseFormBody } from '../decode';
import { PASSWORD_FIELDS } from '../knowledge';
import { searchParamsOf, siteOf } from '../sites';
import type { SiteRole } from './types';

function isLoginRequest(ex: Exchange): boolean {
  const q = searchParamsOf(ex.url);
  if (q.has('SAMLRequest')) return true;
  if (q.has('client_id') && (q.has('response_type') || q.has('redirect_uri'))) return true;
  const form = parseFormBody(ex.postData);
  return !!form && [...form.keys()].some((k) => PASSWORD_FIELDS.test(k));
}

/** Labels each site: the app (where the visit started), a login provider, or another site. */
export function assignRoles(documents: Exchange[]): Record<string, SiteRole> {
  const roles: Record<string, SiteRole> = {};
  const first = documents[0];
  if (!first) return roles;
  const appSite = siteOf(first.url);
  for (const ex of documents) {
    const site = siteOf(ex.url);
    if (site !== appSite && isLoginRequest(ex)) roles[site] = 'login';
  }
  for (const ex of documents) {
    const site = siteOf(ex.url);
    roles[site] ??= site === appSite ? 'app' : 'other';
  }
  roles[appSite] = 'app';
  return roles;
}
