import { describe, expect, it } from 'vitest';
import { FIXTURES, loadFixture } from '../../test/fixtures';
import type { Exchange } from '../model';
import { curlCommand, rawHttpRequest } from '.';

const SECRET = 'opaque-secret-0123456789abcdef';

function login(): Exchange {
  return {
    id: 'r:0',
    requestId: 'r',
    hop: 0,
    url: `https://api.example.test/v1/login?access_token=${SECRET}&lang=en`,
    method: 'POST',
    resourceType: 'Fetch',
    initiatorType: 'script',
    startedAt: 0,
    requestHeaders: {
      ':authority': 'api.example.test',
      cookie: `sid=${SECRET}`,
      'content-type': 'application/x-www-form-urlencoded',
      'content-length': '1',
    },
    postData: `username=dana&password=${SECRET}`,
    cookiesSent: [],
    cookiesSet: [],
  };
}

describe('rawHttpRequest', () => {
  it('gives a request a proxy tool can read, with secrets hidden', () => {
    const raw = rawHttpRequest(login());
    const [head = '', body] = raw.split('\r\n\r\n');
    const lines = head.split('\r\n');
    expect(lines[0]).toMatch(/^POST \/v1\/login\?access_token=<hidden>&lang=en HTTP\/1\.1$/);
    expect(lines[1]).toBe('Host: api.example.test');
    expect(head).toContain('cookie: sid=<cookie value hidden>');
    expect(head).not.toContain(':authority');
    expect(head).toContain(`Content-Length: ${new TextEncoder().encode(body ?? '').length}`);
    expect(raw).not.toContain(SECRET);
  });

  it('keeps the real values only when asked, for a local copy', () => {
    const raw = rawHttpRequest(login(), { real: true });
    expect(raw).toContain(`access_token=${SECRET}`);
    expect(raw).toContain(`cookie: sid=${SECRET}`);
    expect(raw.endsWith(`password=${SECRET}`)).toBe(true);
    expect(curlCommand(login(), { real: true })).toContain(`password=${SECRET}`);
  });

  it('cannot be split into a second request by a recorded line break', () => {
    const ex = { ...login(), requestHeaders: { 'x-note': 'a\r\nHost: evil.test' } };
    const head = rawHttpRequest(ex, { real: true }).split('\r\n\r\n')[0] ?? '';
    expect(head.split('\r\n').filter((l) => l.startsWith('Host:'))).toHaveLength(1);
  });

  it('never puts a planted secret into a masked copy', () => {
    const canary = 'CANARY-RAW-SECRET-41f2';
    for (const name of FIXTURES) {
      for (const ex of loadFixture(name).exchanges) {
        const raw = rawHttpRequest({
          ...ex,
          url: `${ex.url}${ex.url.includes('?') ? '&' : '?'}token=${canary}`,
          requestHeaders: { ...ex.requestHeaders, authorization: `Bearer ${canary}` },
          postData: ex.postData ?? `password=${canary}`,
        });
        expect(raw, name).not.toContain(canary);
      }
    }
  });
});
