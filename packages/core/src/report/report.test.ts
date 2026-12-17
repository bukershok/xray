import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EXTENSION_FIXTURES, FIXTURES, loadFixture, type FixtureName } from '../../test/fixtures';
import { analyze } from '../findings';
import { harToRecording } from '../har';
import { insightsOf } from '../insights';
import { maskRecording } from '../masking';
import type { Exchange, Recording } from '../model';
import { markdownReport } from '.';
import { mdCode, mdText } from './escape';

const CANARY = 'CANARY-REPORT-SECRET-4c2b8e';

/** Puts the canary into the address and credentials of the exchange that a rule reports on. */
function plantInFailing(name: FixtureName, isFailing: (ex: Exchange) => boolean): Recording {
  const rec = loadFixture(name);
  return {
    ...rec,
    exchanges: rec.exchanges.map((ex) =>
      isFailing(ex)
        ? {
            ...ex,
            url: `${ex.url}?session=${CANARY}&access_token=${CANARY}`,
            requestHeaders: {
              ...ex.requestHeaders,
              authorization: `Bearer ${CANARY}`,
              cookie: `sid=${CANARY}`,
            },
          }
        : ex,
    ),
  };
}

describe('markdownReport: content', () => {
  it('reports a redirect loop with its cause, steps, sign-in and cookie flags', () => {
    const md = markdownReport(loadFixture('saml-loop-staging'));
    expect(md).toMatch(/^# Xray report: saml-loop-staging\n/);
    expect(md).toContain('- **Start address:** `http://localhost:4100/dashboard`');
    expect(md).toMatch(/\*\*Most likely cause:\*\* The sid cookie is set, but the browser/);
    expect(md).toContain(
      '1. Opened localhost:4100/dashboard: `GET localhost:4100/dashboard` → 302',
    );
    expect(md).toContain('- **What is wrong:**');
    expect(md).toContain('- **Evidence:**');
    expect(md).toContain('SAML 2.0');
    expect(md).toContain('- `sid` for `localhost`: HttpOnly yes, Secure no, SameSite Strict');
    expect(md).toContain('stuck in a loop');
  });

  it('reports a CORS block with its fix and the API that failed', () => {
    const md = markdownReport(loadFixture('cors-missing-header'));
    expect(md).toMatch(
      /\*\*Most likely cause:\*\* A call to 127\.0\.0\.1:4200 was blocked by CORS/,
    );
    expect(md).toContain('**Fix:** Make the server return Access-Control-Allow-Origin');
    expect(md).toContain('`127.0.0.1:4200` (third party): 1 call, 1 failed, 1 blocked by CORS');
  });

  it('shows TLS details when the browser recorded them', () => {
    expect(markdownReport(loadFixture('tls-secure-page'))).toMatch(/: encrypted with TLS 1\.\d/);
  });

  it('says what an imported HAR file cannot show, instead of "fine"', () => {
    const path = fileURLToPath(new URL('../../test/fixtures/login-redirect.har', import.meta.url));
    const result = harToRecording(readFileSync(path, 'utf8'), { id: 'h', name: 'Login (HAR)' });
    if (!result.ok) throw new Error(result.error);
    const md = markdownReport(result.recording);
    expect(md).toContain('**Imported from a HAR file:**');
    expect(md).toContain(
      '- `app.example.test`: encrypted; details not available in an imported file',
    );
    expect(md).toContain('Browser storage: not available in an imported file.');
    expect(md).toContain('HttpOnly yes, Secure yes, SameSite Lax');
  });
});

describe('markdownReport: masking', () => {
  it('gives the same findings for a masked copy as for the original, in every lab fixture', () => {
    for (const name of FIXTURES) {
      const raw = loadFixture(name);
      const rules = (r: Recording) => analyze(r).findings.map((f) => `${f.ruleId} ${f.severity}`);
      expect(rules(maskRecording(raw).recording), name).toEqual(rules(raw));
    }
  });

  it('gives the same sign-in, APIs and cookie flags for a masked copy, in every lab fixture', () => {
    const view = (r: Recording) => {
      const i = insightsOf(r, analyze(r).story);
      return {
        flows: i.signIn.flows.map((f) => [f.title, f.stages.map((s) => s.label)]),
        apis: i.apis.hosts.map((h) => [h.host, h.calls, h.endpoints.map((e) => e.pathTemplate)]),
        cookies: i.security.cookies.map((c) => [c.name, c.login, c.httpOnly, c.secure, c.sameSite]),
      };
    };
    for (const name of FIXTURES) {
      const raw = loadFixture(name);
      expect(view(maskRecording(raw).recording), name).toEqual(view(raw));
    }
  });

  it('never puts a planted secret into a report, even where findings quote addresses', () => {
    const planted = [
      plantInFailing('server-error', (ex) => (ex.response?.status ?? 0) >= 500),
      plantInFailing('cors-missing-header', (ex) => !!ex.failure?.corsError),
    ];
    for (const rec of planted) {
      // The plant reaches finding text made from the raw recording: the report must not use it.
      expect(JSON.stringify(analyze(rec).findings)).toContain(CANARY);
      expect(markdownReport(rec)).not.toContain(CANARY);
    }
    for (const name of FIXTURES) {
      const rec = plantInFailing(name, () => true);
      expect(markdownReport(rec), name).not.toContain(CANARY);
    }
  });
});

describe('markdownReport: what extensions sent', () => {
  it('never puts a secret from an extension request into the report', () => {
    for (const name of EXTENSION_FIXTURES) {
      const rec = loadFixture(name);
      const plant = (ex: Exchange): Exchange => ({
        ...ex,
        url: `${ex.url}${ex.url.includes('?') ? '&' : '?'}access_token=${CANARY}`,
        requestHeaders: { ...ex.requestHeaders, authorization: `Bearer ${CANARY}` },
        postData: JSON.stringify({ cookies: [{ name: 'sid', value: CANARY }], password: CANARY }),
      });
      const planted: Recording = {
        ...rec,
        exchanges: rec.exchanges.map((ex) => (ex.extension ? plant(ex) : ex)),
        extensionExchanges: rec.extensionExchanges?.map(plant),
      };
      expect(markdownReport(planted), name).not.toContain(CANARY);
    }
  });
});

describe('markdownReport: hostile recorded text', () => {
  const HOSTILE = '[click](https://evil.test) <img src=x onerror=alert(1)> `code` *bold* _i_ | # x';

  function hostileRecording(): Recording {
    const rec = loadFixture('cors-missing-header');
    const [first, ...rest] = rec.exchanges;
    return {
      ...rec,
      name: `Ticket\n# Injected heading\n${HOSTILE}`,
      browser: HOSTILE,
      startUrl: 'http://localhost:4100/[click](https://evil.test)/x',
      exchanges: [
        { ...first!, url: 'http://localhost:4100/[click](https://evil.test)/`x`' },
        ...rest,
      ],
    };
  }

  it('keeps recorded text inert: no links, images, HTML or headings get through', () => {
    const md = markdownReport(hostileRecording());
    const outsideCode = md.replace(/\\`/g, '').replace(/`[^`\n]*`/g, '');
    expect(outsideCode).not.toMatch(/(?<!\\)[[\]<>]/);
    expect(md).not.toMatch(/(?<!\\)<img/);
    expect(md).not.toMatch(/^#+\s*Injected/m);
    // Renderers link a bare address or email by themselves, so those must sit in code.
    expect(outsideCode).not.toMatch(/:\/\/|@/);
    expect(md).toContain(
      '# Xray report: Ticket \\# Injected heading `[click](https://evil.test)` \\<img',
    );
  });

  it('escapes text and neutralises backticks in code', () => {
    expect(mdText(HOSTILE)).toBe(
      '`[click](https://evil.test)` \\<img src=x onerror=alert\\(1\\)\\> \\`code\\` \\*bold\\* \\_i\\_ \\| \\# x',
    );
    expect(mdCode('a`b\nc\u202Ed')).toBe("`a'b c d`");
    expect(mdCode('')).toBe('(none)');
  });
});
