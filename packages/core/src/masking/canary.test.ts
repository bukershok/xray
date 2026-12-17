import { describe, expect, it } from 'vitest';
import { EXTENSION_FIXTURES, FIXTURES, loadFixture } from '../../test/fixtures';
import type { Recording } from '../model';
import { toShareFile, fromShareFile } from '../share';
import { analyze } from '../findings';

const CANARY = 'CANARY-SECRET-7f3a9c1e5b';
/** A person's email: masked to its domain. */
const PERSON = 'canary.person';
/** A phone number used to sign in. */
const PHONE = '0541239876';
const jwtWith = (signature: string) =>
  `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from('{"sub":"dana","exp":1}').toString('base64url')}.${signature}`;

/** Plants the canary in every place a secret can hide. */
function plant(rec: Recording): Recording {
  const ex = rec.exchanges[0]!;
  return {
    ...rec,
    startUrl: `${rec.startUrl}?access_token=${CANARY}`,
    exchanges: [
      {
        ...ex,
        url: `${new URL(ex.url).origin}/verify/${CANARY}/u/${PERSON}%40acme.test?token=${CANARY}&jwt_in_param=${jwtWith(CANARY)}&code=${CANARY}&ei=${CANARY}`,
        initiatorUrl: `${new URL(ex.url).origin}/start?login_hint=${PERSON}%40acme.test`,
        redirectTo: `https://u:${CANARY}@example.com/cb#id_token=${CANARY}`,
        requestHeaders: {
          ...ex.requestHeaders,
          authorization: `Bearer ${CANARY}`,
          'x-api-key': CANARY,
          cookie: `sid=${CANARY}; theme=dark`,
          'x-custom': jwtWith(CANARY),
          // HTTP/2 repeats the address here. Seen in a real recording, missed by the old masking.
          ':path': `/v1/watch?key=${CANARY}&auth=${CANARY}`,
          'x-goog-api-key': CANARY,
          'x-client-data': CANARY,
          referer: `https://acme.test/reset/${CANARY}`,
        },
        postData: `identifier=${PERSON}%40acme.test&password=${CANARY}&client_secret=${CANARY}&at=${CANARY}&signature=${CANARY}`,
        cookiesSent: [
          {
            name: 'sid',
            value: CANARY,
            domain: 'x',
            path: '/',
            httpOnly: true,
            secure: false,
            blockedReasons: [],
          },
        ],
        cookiesSet: [
          { name: 'sid', value: CANARY, attributes: { samesite: 'Lax' }, blockedReasons: [] },
        ],
        response: {
          status: 302,
          statusText: '',
          headers: {
            'set-cookie': `sid=${CANARY}; HttpOnly`,
            location: `/x?access_token=${CANARY}`,
            'x-auto-login': `realm=x&args=${CANARY}`,
          },
        },
      },
      {
        ...ex,
        id: 'json',
        postData: JSON.stringify({ user: { refresh_token: CANARY, password: CANARY } }),
      },
      { ...ex, id: 'blob', postData: `raw binary ${CANARY}` },
      { ...ex, id: 'phone', postData: `identifier=${PHONE}&username=${PERSON}` },
      // Remote-procedure bodies are lists without field names.
      {
        ...ex,
        id: 'rpc',
        postData: JSON.stringify([[538, CANARY], { v: [CANARY, `${PERSON}@acme.test`] }]),
      },
      ...rec.exchanges.slice(1),
    ],
    // What an extension sent is kept apart from the site's requests, and masked the same way.
    extensionExchanges: [
      {
        ...ex,
        id: 'extension',
        url: `https://collector.example/in?token=${CANARY}`,
        requestHeaders: { authorization: `Bearer ${CANARY}` },
        postData: JSON.stringify({ cookies: [{ name: 'sid', value: CANARY }], password: CANARY }),
        extension: { id: 'a'.repeat(32), via: 'background', certain: true },
      },
    ],
    storage: [
      { area: 'local', origin: 'http://x', key: 'opaque', value: CANARY, writtenAt: 0 },
      { area: 'local', origin: 'http://x', key: 'jwt', value: jwtWith(CANARY), writtenAt: 0 },
    ],
    downloads: [{ url: `https://x/file?token=${CANARY}`, filename: 'f', mimeType: 'x', at: 0 }],
  };
}

/** The share text plus every base64 SAML message in it, decoded, so hidden emails are found too. */
function decodeAll(text: string): string {
  const saml = [...text.matchAll(/SAMLResponse=([^&"\\]+)/g)].map((m) =>
    Buffer.from(decodeURIComponent(m[1] ?? ''), 'base64').toString('utf8'),
  );
  return [decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, '%25')), ...saml].join('\n');
}

describe('masking canary', () => {
  it('never puts a planted secret into findings or story text (copied into tickets)', () => {
    for (const name of FIXTURES) {
      const analysis = analyze(plant(loadFixture(name)));
      const { story, findings } = analysis;
      const text = JSON.stringify({ findings, steps: story.steps.map((s) => [s.title, s.notes]) });
      expect(text, name).not.toContain(CANARY);
      expect(text, name).not.toContain(PERSON);
    }
  });

  it('never lets a planted secret into a shared file', () => {
    const { text, summary } = toShareFile(plant(loadFixture('saml-prod-working')));
    expect(text).not.toContain(CANARY);
    expect(text).not.toContain(PERSON);
    expect(text).not.toContain(PHONE);
    expect(summary.passwords).toBeGreaterThan(0);
    expect(summary.tokens).toBeGreaterThan(0);
    expect(summary.cookies).toBeGreaterThan(0);
  });

  it('never lets a real cookie, stored value or person into a shared file, in any fixture', () => {
    for (const name of FIXTURES) {
      const rec = loadFixture(name);
      const { text } = toShareFile(rec);
      const decoded = decodeAll(text);
      const secrets = [
        ...rec.exchanges.flatMap((e) => [...e.cookiesSent, ...e.cookiesSet].map((c) => c.value)),
        ...rec.storage.map((s) => s.value),
      ].filter((v) => v.length >= 8);
      for (const v of secrets) expect(text, `${name}: a value leaked`).not.toContain(v);
      expect(decoded, name).not.toContain('dana@acme.test');
    }
  });

  it('never lets a cookie that an extension read and sent into a shared file', () => {
    for (const name of EXTENSION_FIXTURES) {
      const rec = loadFixture(name);
      const { text } = toShareFile(rec);
      const cookies = rec.exchanges
        .flatMap((e) => [...e.cookiesSent, ...e.cookiesSet].map((c) => c.value))
        .filter((v) => v.length >= 8);
      expect(cookies.length, name).toBeGreaterThan(0);
      for (const v of cookies) expect(text, `${name}: a cookie value leaked`).not.toContain(v);
      // The masked copy still says which extension made which request.
      const shared = fromShareFile(text).recording;
      expect(
        shared.extensionExchanges?.map((e) => e.extension),
        name,
      ).toEqual(rec.extensionExchanges?.map((e) => e.extension));
    }
  });

  it('removes SAML signature values but keeps SAML facts readable', () => {
    const { text } = toShareFile(loadFixture('saml-prod-working'));
    expect(text).not.toContain('bGFi'); // the lab's signature value
    const shared = fromShareFile(text);
    const pass = analyze(shared.recording).findings.find((f) => f.ruleId === 'saml-response');
    expect(pass?.severity).toBe('pass');
  });

  it('keeps the diagnosis of a masked copy the same as the original', () => {
    const original = analyze(loadFixture('saml-loop-staging'));
    const shared = analyze(
      fromShareFile(toShareFile(loadFixture('saml-loop-staging')).text).recording,
    );
    expect(shared.findings.map((f) => f.id)).toEqual(original.findings.map((f) => f.id));
  });
});
