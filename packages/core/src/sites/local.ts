import { hostnameOf } from './site';

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const LOOPBACK_IPV4 = /^127(?:\.\d{1,3}){3}$/;

/** Host name without the brackets an IPv6 address has in a web address. */
function bareHostname(url: string): string {
  return hostnameOf(url)
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
}

/**
 * localhost, *.localhost, 127.0.0.0/8 and ::1. Browsers treat these as secure contexts even over
 * http, because the traffic never leaves this computer.
 */
export function isLoopback(url: string): boolean {
  const host = bareHostname(url);
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    LOOPBACK_IPV4.test(host) ||
    host === '::1'
  );
}

/** A loopback host or any IP address. Browsers ignore HSTS for IP addresses. */
export function isLocalOrIp(url: string): boolean {
  const host = bareHostname(url);
  return isLoopback(url) || IPV4.test(host) || host.includes(':');
}
