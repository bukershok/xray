import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXTURES, loadFixture } from '../../test/fixtures';
import type { Exchange } from '../model';
import { curlCommand } from '.';

function exchange(overrides: Partial<Exchange>): Exchange {
  return {
    id: 'r:0',
    requestId: 'r',
    hop: 0,
    url: 'https://api.example.test/v1/login',
    method: 'POST',
    resourceType: 'Fetch',
    initiatorType: 'script',
    startedAt: 0,
    requestHeaders: {},
    cookiesSent: [],
    cookiesSet: [],
    ...overrides,
  };
}

/** Runs the command in a real POSIX shell with curl replaced, and returns the arguments it got. */
function shellArgs(command: string): string[] {
  const separator = '--ARG--';
  const fake = `curl() { for a in "$@"; do printf '%s${separator}' "$a"; done; }\n`;
  const out = execFileSync('/bin/sh', ['-c', fake + command], { encoding: 'utf8' });
  return out.split(separator).slice(0, -1);
}

describe('curlCommand: masking', () => {
  const secret = 'opaque-secret-0123456789abcdef';
  const cmd = curlCommand(
    exchange({
      url: `https://api.example.test/v1/login?access_token=${secret}&lang=en`,
      requestHeaders: {
        ':path': `/v1/login?access_token=${secret}`,
        accept: 'application/json',
        authorization: `Bearer ${secret}`,
        cookie: `sid=${secret}; theme=dark`,
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': '42',
      },
      postData: `username=dana%40acme.test&password=${secret}&remember=true`,
    }),
  );

  it('hides cookies, credentials and secret fields behind placeholders', () => {
    expect(cmd).not.toContain(secret);
    expect(cmd).toContain(
      `--header 'cookie: sid=<cookie value hidden>; theme=<cookie value hidden>'`,
    );
    expect(cmd).toContain(`--header 'authorization: Bearer <value hidden>'`);
    expect(cmd).toContain('access_token=<hidden>&lang=en');
    expect(cmd).toContain('password=<value hidden>');
    expect(cmd).toContain('remember=true');
    expect(cmd).not.toContain('dana');
  });

  it('keeps what a reader needs and drops what curl must work out itself', () => {
    expect(cmd).toMatch(
      /^curl --request 'POST' \\\n {2}--url 'https:\/\/api\.example\.test\/v1\/login/,
    );
    expect(cmd).toContain(`--header 'accept: application/json'`);
    expect(cmd).not.toContain(':path');
    expect(cmd).not.toContain('content-length');
  });

  it('keeps a JWT readable but without its signature, as masking does everywhere', () => {
    const jwt = `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from('{"iss":"https://idp.test","sub":"dana"}').toString('base64url')}.c2lnbmF0dXJlLXNlY3JldA`;
    const out = curlCommand(exchange({ requestHeaders: { authorization: `Bearer ${jwt}` } }));
    expect(out).not.toContain('c2lnbmF0dXJlLXNlY3JldA');
    expect(out).toMatch(/authorization: Bearer eyJ[\w-]+\.[\w-]+\.MASKED'/);
  });
});

describe.skipIf(process.platform === 'win32')('curlCommand: shell quoting', () => {
  it('keeps hostile recorded values literal in a real shell', () => {
    const dir = mkdtempSync(join(tmpdir(), 'xray-curl-'));
    const flag = join(dir, 'ran');
    try {
      const hostile = {
        method: "GET'; touch " + flag + "; echo '",
        url: `https://x.test/a'; touch ${flag}; '/b?q=$(touch ${flag})`,
        requestHeaders: {
          'user-agent': `ua'"$(touch ${flag})\`touch ${flag}\`\nx-injected: 1`,
          accept: `'; rm -rf ~; '`,
          'content-type': 'application/json',
        },
        postData: JSON.stringify({ [`'; touch ${flag}; echo '`]: true }),
      };
      const args = shellArgs(curlCommand(exchange(hostile)));
      expect(existsSync(flag)).toBe(false);
      expect(args[0]).toBe('--request');
      expect(args[1]).toBe(hostile.method);
      expect(args).toContain(`accept: '; rm -rf ~; '`);
      expect(args.filter((a) => a.startsWith('user-agent:'))[0]).not.toContain('\n');
      expect(args.at(-1)).toContain(`'; touch ${flag}; echo '`);
      expect(args).toHaveLength(12);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('gives a command every shell can read, for every request in the lab fixtures', () => {
    for (const name of FIXTURES) {
      for (const ex of loadFixture(name).exchanges) {
        expect(shellArgs(curlCommand(ex))[1], name).toBe(ex.method);
      }
    }
  });
});

describe('curlCommand: canary', () => {
  const CANARY = 'CANARY-CURL-SECRET-9a8b7c';

  it('never puts a planted secret into a command', () => {
    for (const name of FIXTURES) {
      for (const ex of loadFixture(name).exchanges) {
        const planted = {
          ...ex,
          url: `${ex.url}${ex.url.includes('?') ? '&' : '?'}token=${CANARY}`,
          requestHeaders: {
            ...ex.requestHeaders,
            authorization: `Basic ${CANARY}`,
            cookie: `sid=${CANARY}`,
            'x-custom': CANARY,
            referer: `https://x.test/reset/${CANARY}`,
          },
          postData: ex.postData ?? `password=${CANARY}&client_secret=${CANARY}`,
        };
        const out = curlCommand(planted);
        expect(decodeURIComponent(out.replace(/%(?![0-9a-f]{2})/gi, '%25')), name).not.toContain(
          CANARY,
        );
      }
    }
  });
});
