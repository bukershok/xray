// Which security headers the site's own pages sent. Pure: the window imports the list of
// headers through view.ts, so this file must not use Node.js.
import type { Exchange, Recording } from '../model';
import { hostOf, pathOf } from '../sites';
import { partyOf } from '../sites';
import type { HeaderCheck, PageHeaders, SecurityHeaderId } from './types';

/** Long policies are cut to this many characters. */
const MAX_VALUE_LENGTH = 120;
const REDIRECT_MIN = 300;
const REDIRECT_MAX = 399;

export interface SecurityHeaderInfo {
  id: SecurityHeaderId;
  /** The header's name, or names when either one does the job. */
  name: string;
  /** A short name for summary lines. */
  short: string;
  /** What it does, in one plain sentence. */
  what: string;
}

/** The headers Xray checks, in the order it shows them. */
export const SECURITY_HEADERS: readonly SecurityHeaderInfo[] = [
  {
    id: 'hsts',
    short: 'HSTS',
    name: 'Strict-Transport-Security',
    what: 'Tells the browser to use only HTTPS for this site, even if a link says http.',
  },
  {
    id: 'csp',
    short: 'CSP',
    name: 'Content-Security-Policy',
    what: 'Lists where scripts and other content may come from. It limits the harm of injected code.',
  },
  {
    id: 'frame',
    short: 'frame protection',
    name: 'X-Frame-Options or CSP frame-ancestors',
    what: 'Stops other sites from showing this page in a hidden frame to trick clicks.',
  },
  {
    id: 'nosniff',
    short: 'X-Content-Type-Options',
    name: 'X-Content-Type-Options',
    what: 'Stops the browser from guessing a file type, so a text file cannot run as a script.',
  },
  {
    id: 'referrer',
    short: 'Referrer-Policy',
    name: 'Referrer-Policy',
    what: 'Controls how much of the page address is sent to other sites when you follow a link.',
  },
  {
    id: 'permissions',
    short: 'Permissions-Policy',
    name: 'Permissions-Policy',
    what: 'Turns off browser features the page does not need, such as the camera or location.',
  },
  {
    id: 'coop',
    short: 'COOP',
    name: 'Cross-Origin-Opener-Policy',
    what: 'Keeps windows from other sites from reaching into this page.',
  },
];

function cut(value: string): string {
  return value.length > MAX_VALUE_LENGTH ? `${value.slice(0, MAX_VALUE_LENGTH)}…` : value;
}

function check(
  id: SecurityHeaderId,
  headers: Record<string, string>,
  encrypted: boolean,
): HeaderCheck {
  const csp = headers['content-security-policy'];
  switch (id) {
    case 'hsts': {
      const value = headers['strict-transport-security'];
      if (!encrypted) return { id, state: 'not-needed' };
      return value ? { id, state: 'present', value: cut(value) } : { id, state: 'missing' };
    }
    case 'csp':
      return csp ? { id, state: 'present', value: cut(csp) } : { id, state: 'missing' };
    case 'frame': {
      const framed = !!headers['x-frame-options'] || /frame-ancestors/i.test(csp ?? '');
      return { id, state: framed ? 'present' : 'missing' };
    }
    case 'nosniff':
      return { id, state: headers['x-content-type-options'] ? 'present' : 'missing' };
    case 'referrer':
      return { id, state: headers['referrer-policy'] ? 'present' : 'missing' };
    case 'permissions':
      return { id, state: headers['permissions-policy'] ? 'present' : 'missing' };
    case 'coop':
      return { id, state: headers['cross-origin-opener-policy'] ? 'present' : 'missing' };
  }
}

/** A page the browser showed: a document answer that was not a redirect. */
function isShownPage(ex: Exchange): boolean {
  const status = ex.response?.status;
  if (ex.resourceType !== 'Document' || status === undefined) return false;
  return status < REDIRECT_MIN || status > REDIRECT_MAX;
}

function pageHeaders(ex: Exchange, headers: Record<string, string>): PageHeaders {
  const encrypted = /^https:/i.test(ex.url);
  const checks = SECURITY_HEADERS.map((h) => check(h.id, headers, encrypted));
  return {
    exchangeId: ex.id,
    page: `${hostOf(ex.url)}${pathOf(ex.url)}`,
    encrypted,
    checks,
    missing: checks.filter((c) => c.state === 'missing').map((c) => c.id),
  };
}

/** Each page of the site's own, once per address, with the security headers it sent. */
export function listPageHeaders(recording: Recording): PageHeaders[] {
  const pages = new Map<string, PageHeaders>();
  for (const ex of recording.exchanges) {
    if (!isShownPage(ex) || partyOf(ex.url, recording.startUrl) !== 'first') continue;
    const page = pageHeaders(ex, ex.response?.headers ?? {});
    if (!pages.has(page.page)) pages.set(page.page, page);
  }
  return [...pages.values()];
}
