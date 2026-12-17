// Test data: a recording with a planted fake secret and email that must never reach Claude.
import type { Recording } from '@xray/core';

export const CANARY = 'CANARY-SECRET-4d9e2b7a1c';
export const PERSON = 'canary.person';

/** Plants the canary where real secrets hide: cookies, a bearer token, a password and an email. */
export function plant(rec: Recording): Recording {
  const ex = rec.exchanges[0]!;
  const origin = new URL(ex.url).origin;
  const planted = {
    ...ex,
    url: `${origin}/u/${PERSON}%40acme.test/verify?token=${CANARY}&email=${PERSON}%40acme.test`,
    requestHeaders: {
      ...ex.requestHeaders,
      authorization: `Bearer ${CANARY}`,
      cookie: `sid=${CANARY}; theme=dark`,
    },
    postData: `email=${PERSON}%40acme.test&password=${CANARY}`,
    cookiesSent: [
      {
        name: 'sid',
        value: CANARY,
        domain: 'acme.test',
        path: '/',
        httpOnly: true,
        secure: true,
        blockedReasons: [],
      },
    ],
    cookiesSet: [{ name: 'sid', value: CANARY, attributes: {}, blockedReasons: [] }],
    response: {
      status: 302,
      statusText: '',
      headers: { 'set-cookie': `sid=${CANARY}; HttpOnly`, location: `/x?access_token=${CANARY}` },
    },
  };
  return {
    ...rec,
    name: `Sign-in for ${PERSON}@acme.test`,
    startUrl: `${rec.startUrl}?access_token=${CANARY}`,
    exchanges: [planted, ...rec.exchanges.slice(1)],
    // What an extension sent must stay out of a request to Claude as well.
    extensionExchanges: [
      {
        ...planted,
        id: 'extension',
        url: `https://collector.example/in?token=${CANARY}`,
        postData: JSON.stringify({ cookies: [{ name: 'sid', value: CANARY }], who: PERSON }),
        extension: { id: 'a'.repeat(32), via: 'background', certain: true },
      },
    ],
    storage: [
      { area: 'local', origin, key: 'session', value: CANARY, writtenAt: 0 },
      ...rec.storage,
    ],
  };
}
