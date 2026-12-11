import { header, headerPrefix } from '../signals';
import type { Fingerprint } from '../types';

export const SERVERS: readonly Fingerprint[] = [
  {
    id: 'nginx',
    name: 'nginx',
    category: 'server',
    what: 'Web server and reverse proxy',
    signals: [header('server', /^nginx(?:\/(\d+(?:\.\d+)*))?\b/i)],
  },
  {
    id: 'apache',
    name: 'Apache HTTP Server',
    category: 'server',
    what: 'Web server',
    signals: [header('server', /^apache(?!-)(?:\/(\d+(?:\.\d+)*))?\b/i)],
  },
  {
    id: 'tomcat',
    name: 'Apache Tomcat',
    category: 'server',
    what: 'Java web server',
    signals: [header('server', /^apache-coyote\b/i, { likely: true })],
  },
  {
    id: 'iis',
    name: 'Microsoft IIS',
    category: 'server',
    what: 'Windows web server',
    signals: [header('server', /^microsoft-iis(?:\/(\d+(?:\.\d+)*))?/i)],
  },
  {
    id: 'litespeed',
    name: 'LiteSpeed',
    category: 'server',
    what: 'Web server',
    signals: [header('server', /^litespeed\b/i)],
  },
  {
    id: 'openresty',
    name: 'OpenResty',
    category: 'server',
    what: 'Web server built on nginx',
    signals: [header('server', /^openresty(?:\/(\d+(?:\.\d+)*))?\b/i)],
  },
  {
    id: 'caddy',
    name: 'Caddy',
    category: 'server',
    what: 'Web server with automatic HTTPS',
    signals: [header('server', /^caddy\b/i)],
  },
  {
    id: 'envoy',
    name: 'Envoy',
    category: 'server',
    what: 'Proxy in front of the servers',
    signals: [header('server', /^envoy\b/i), headerPrefix('x-envoy-')],
  },
  {
    id: 'gunicorn',
    name: 'Gunicorn',
    category: 'server',
    what: 'Python web server',
    signals: [header('server', /^gunicorn(?:\/(\d+(?:\.\d+)*))?\b/i)],
  },
  {
    id: 'kestrel',
    name: 'Kestrel',
    category: 'server',
    what: '.NET web server',
    signals: [header('server', /^kestrel\b/i)],
  },
  {
    id: 'jetty',
    name: 'Jetty',
    category: 'server',
    what: 'Java web server',
    signals: [header('server', /^jetty\b(?:\((\d+(?:\.\d+)*))?/i)],
  },
  {
    id: 'varnish',
    name: 'Varnish',
    category: 'server',
    what: 'Cache in front of the web server',
    signals: [header('x-varnish'), header('via', /\bvarnish\b/i)],
  },
];
