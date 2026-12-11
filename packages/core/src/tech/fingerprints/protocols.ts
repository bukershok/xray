import { header } from '../signals';
import type { Fingerprint } from '../types';

export const PROTOCOLS: readonly Fingerprint[] = [
  {
    id: 'http3',
    name: 'HTTP/3',
    category: 'other',
    what: 'Newer, faster way to talk to the server (offered by alt-svc)',
    signals: [header('alt-svc', /(?:^|[\s,])h3(?:-\d+)?=/i)],
  },
  {
    id: 'hsts',
    name: 'HTTP Strict Transport Security',
    category: 'security',
    what: 'Tells the browser to always use HTTPS',
    signals: [header('strict-transport-security', /\bmax-age=\s*"?[1-9]/i)],
  },
  {
    id: 'csp',
    name: 'Content Security Policy',
    category: 'security',
    what: 'Limits which scripts and files the page may load',
    signals: [header('content-security-policy')],
  },
];
