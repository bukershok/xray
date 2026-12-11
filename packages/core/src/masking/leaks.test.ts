import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import type { Exchange, Recording } from '../model';
import { maskRecording } from './recording';

// Inputs found by an independent review. Each one leaked through an earlier version of masking.
// The planted values do not follow the masking code's own limits (length, letters and digits).
const PASSWORD = 'hunter2';
const NEW_PASSWORD = 'CorrectHorseBattery';
const OTP = '123456';
const PHONE = '0541239876';
const FIRST_NAME = 'Danuta';
const RESET = 'a1b2c3d4e5f6a7b8';
const CARD = '4111111111111111';
const EMAIL = 'dana.canary@acme.test';
const SHORT_TOKEN = 'abc123def';

const base = loadFixture('saml-prod-working');
const template = base.exchanges[0]!;

function withRequest(parts: Partial<Exchange>): Recording {
  return { ...base, exchanges: [{ ...template, ...parts }], storage: [], downloads: [] };
}

const b64url = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const jwt = (claims: object) =>
  `${b64url({ alg: 'RS256' })}.${b64url(claims)}.c2lnbmF0dXJlLXZhbHVl`;

/** The masked copy as text, with percent-encoding, JWT claims and SAML messages decoded. */
function sharedText(rec: Recording): string {
  const text = JSON.stringify(maskRecording(rec).recording);
  const plain = decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, '%25'));
  const claims = [...plain.matchAll(/eyJ[\w-]*\.(eyJ[\w-]*)\./g)].map((m) =>
    Buffer.from(m[1] ?? '', 'base64url').toString('utf8'),
  );
  const saml = [...plain.matchAll(/SAML(?:Request|Response)=([A-Za-z0-9+/=]+)/g)].map((m) => {
    const raw = Buffer.from(m[1] ?? '', 'base64');
    try {
      return inflateRawSync(raw).toString('utf8');
    } catch {
      return raw.toString('utf8');
    }
  });
  return [plain, ...claims, ...saml].join('\n');
}

const form = { 'content-type': 'application/x-www-form-urlencoded' };
const json = { 'content-type': 'application/json' };

const CASES: Array<{ name: string; rec: Recording; secrets: string[] }> = [
  {
    name: 'form fields with unlisted names',
    rec: withRequest({
      requestHeaders: form,
      postData: `current_password=${PASSWORD}&new_password=${NEW_PASSWORD}&otp=${OTP}&mobile=${PHONE}&first_name=${FIRST_NAME}&reset_token=${RESET}&card=${CARD}&j_username=${FIRST_NAME}`,
    }),
    secrets: [PASSWORD, NEW_PASSWORD, OTP, PHONE, FIRST_NAME, RESET, CARD],
  },
  {
    name: 'a multipart body',
    rec: withRequest({
      requestHeaders: { 'content-type': 'multipart/form-data; boundary=abc' },
      postData: `--abc\r\nContent-Disposition: form-data; name="password"\r\n\r\n${PASSWORD}\r\n--abc--`,
    }),
    secrets: [PASSWORD],
  },
  {
    name: 'text that only looks like a form',
    rec: withRequest({ requestHeaders: {}, postData: `note: key=${PASSWORD} more` }),
    secrets: [PASSWORD],
  },
  {
    name: 'JSON with camelCase names, numbers, free text and email keys',
    rec: withRequest({
      requestHeaders: json,
      postData: JSON.stringify({
        newPassword: NEW_PASSWORD,
        accessToken: SHORT_TOKEN,
        otp: Number(OTP),
        users: { [EMAIL]: 1 },
        query: `mutation { login(email: "${EMAIL}", password: "${PASSWORD}") }`,
        headers: { Authorization: `Bearer ${jwt({ email: EMAIL })}` },
        to: `${EMAIL},other@acme.test`,
      }),
    }),
    secrets: [NEW_PASSWORD, SHORT_TOKEN, OTP, EMAIL, PASSWORD, 'c2lnbmF0dXJlLXZhbHVl'],
  },
  {
    name: 'person claims in a JWT',
    rec: withRequest({
      url: `https://acme.test/cb?id_token=${jwt({ email: EMAIL, name: FIRST_NAME, sub: RESET, exp: 1 })}`,
    }),
    secrets: [EMAIL, FIRST_NAME, RESET],
  },
  {
    name: 'a deflated SAML request naming the person',
    rec: withRequest({
      url: `https://idp.test/slo?SAMLRequest=${encodeURIComponent(
        deflateRawSync(
          Buffer.from(
            `<samlp:LogoutRequest><saml:NameID>${EMAIL}</saml:NameID></samlp:LogoutRequest>`,
          ),
        ).toString('base64'),
      )}`,
    }),
    secrets: [EMAIL],
  },
  {
    name: 'Basic credentials, short tokens in paths and fragments, data addresses, bare emails',
    rec: withRequest({
      url: `https://acme.test/reset/a1b2c3d4e5f6a7b8c9d0e1f/${PHONE}?${EMAIL}#/reset?token=${SHORT_TOKEN}`,
      initiatorUrl: `data:text/plain,password is ${PASSWORD}`,
      requestHeaders: {
        authorization: `Basic ${Buffer.from(`dana:${PASSWORD}`).toString('base64')}`,
      },
    }),
    secrets: ['a1b2c3d4e5f6a7b8c9d0e1f', PHONE, EMAIL, SHORT_TOKEN, PASSWORD, 'er2', 'ZXIy'],
  },
  {
    name: 'storage keys, file names, recording names and cookie paths',
    rec: {
      ...withRequest({
        cookiesSent: [
          {
            name: 'sid',
            value: 'x',
            domain: 'acme.test',
            path: `/u/${EMAIL}`,
            httpOnly: true,
            secure: true,
            blockedReasons: [],
          },
        ],
      }),
      name: `Login of ${EMAIL}`,
      storage: [
        {
          area: 'local',
          origin: 'https://acme.test',
          key: `CognitoIdentityServiceProvider.4f2a9c1e7b3d5f60a8c2.${EMAIL}.idToken`,
          value: 'x',
          writtenAt: 0,
        },
      ],
      downloads: [
        {
          url: 'https://acme.test/f',
          filename: `${FIRST_NAME}-passport.pdf`,
          mimeType: 'x',
          at: 0,
        },
      ],
    },
    secrets: [EMAIL, FIRST_NAME, '4f2a9c1e7b3d5f60a8c2'],
  },
];

describe('masking leaks found in review', () => {
  for (const c of CASES) {
    it(`hides ${c.name}`, () => {
      const text = sharedText(c.rec);
      for (const secret of c.secrets) expect(text, secret).not.toContain(secret);
    });
  }

  it('keeps what people debug: login fields, JWT timing and the SAML request issuer', () => {
    const text = sharedText(
      withRequest({
        url: `https://idp.test/authorize?client_id=app&scope=openid&redirect_uri=https%3A%2F%2Fapp.test%2Fcb&state=s1&id_token=${jwt({ iss: 'https://idp.test', exp: 99 })}`,
        requestHeaders: form,
        postData: 'grant_type=authorization_code&remember=true',
      }),
    );
    for (const kept of [
      'client_id=app',
      'scope=openid',
      'app.test/cb',
      'state=s1',
      'https://idp.test',
      '"exp":99',
      'grant_type=authorization_code',
      'remember=true',
    ]) {
      expect(text, kept).toContain(kept);
    }
  });
});
