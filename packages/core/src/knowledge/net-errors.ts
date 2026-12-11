/** Chrome network error codes, in plain words. Unknown codes are shown as they are. */
const NET_ERRORS: Record<string, string> = {
  'net::ERR_BLOCKED_BY_CLIENT': 'Blocked by Xray. Restricted mode does not allow this address',
  'net::ERR_NAME_NOT_RESOLVED': 'The site name could not be found (DNS)',
  'net::ERR_CONNECTION_REFUSED': 'The server refused the connection. It may be down',
  'net::ERR_CONNECTION_RESET': 'The connection was cut off',
  'net::ERR_CONNECTION_TIMED_OUT': 'The server did not answer in time',
  'net::ERR_TIMED_OUT': 'The request took too long',
  'net::ERR_CERT_AUTHORITY_INVALID': 'The site certificate is not trusted',
  'net::ERR_CERT_COMMON_NAME_INVALID': 'The site certificate is for a different name',
  'net::ERR_CERT_DATE_INVALID': 'The site certificate has expired or is not valid yet',
  'net::ERR_TOO_MANY_REDIRECTS': 'Too many redirects',
  'net::ERR_INTERNET_DISCONNECTED': 'This computer is offline',
};

export function netErrorText(code: string): string {
  return NET_ERRORS[code] ?? `Failed: ${code}`;
}
