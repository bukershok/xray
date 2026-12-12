import { describe, expect, it } from 'vitest';
import { CERTIFICATE_CHAIN_EVENT, MAX_CHAIN_ORIGINS, type RawEvent } from '@xray/core';
import { certificateWatcher } from './certificates';

const NOW = 1_000;
const tls = { protocol: 'TLS 1.3' };

function answer(url: string, connectionReused = false, securityDetails: unknown = tls) {
  return { response: { url, connectionReused, securityDetails } };
}

function setup(getCertificate: (origin: string) => Promise<unknown>) {
  const events: RawEvent[] = [];
  const asked: string[] = [];
  const watch = certificateWatcher(
    (origin) => {
      asked.push(origin);
      return getCertificate(origin);
    },
    (e) => events.push(e),
    () => NOW,
  );
  return { events, asked, watch };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('certificateWatcher', () => {
  it('asks once per origin, on a new TLS connection, and records the chain', async () => {
    const { events, asked, watch } = setup(() => Promise.resolve({ tableNames: ['AAA', 'BBB'] }));
    watch('Network.responseReceived', answer('https://a.test/page'));
    watch('Network.responseReceived', answer('https://a.test/api'));
    watch('Network.responseReceived', answer('https://b.test/', true));
    watch('Network.responseReceived', answer('http://c.test/', false, undefined));
    await settle();
    expect(asked).toEqual(['https://a.test']);
    expect(events).toEqual([
      {
        t: NOW,
        method: CERTIFICATE_CHAIN_EVENT,
        params: { origin: 'https://a.test', chain: ['AAA', 'BBB'] },
      },
    ]);
  });

  it('asks again on a later new connection when the first answer was empty', async () => {
    const answers = [{ tableNames: [] }, { tableNames: ['AAA'] }];
    const { events, asked, watch } = setup(() => Promise.resolve(answers.shift()));
    watch('Network.requestWillBeSent', {
      redirectResponse: answer('https://idp.test/start').response,
    });
    await settle();
    watch('Network.responseReceived', answer('https://idp.test/login'));
    await settle();
    watch('Network.responseReceived', answer('https://idp.test/again'));
    await settle();
    expect(asked).toEqual(['https://idp.test', 'https://idp.test']);
    expect(events).toHaveLength(1);
  });

  it('also asks for a host seen only in a redirect', async () => {
    const { asked, watch } = setup(() => Promise.resolve({ tableNames: ['AAA'] }));
    watch('Network.requestWillBeSent', {
      redirectResponse: answer('https://idp.test/sso').response,
    });
    await settle();
    expect(asked).toEqual(['https://idp.test']);
  });

  it('keeps recording when the browser has no chain, and stops asking past the limit', async () => {
    const { events, asked, watch } = setup(() => Promise.reject(new Error('not found')));
    for (let i = 0; i <= MAX_CHAIN_ORIGINS; i++) {
      watch('Network.responseReceived', answer(`https://h${i}.test/`));
    }
    watch('Network.responseReceived', { response: 'not an object' });
    await settle();
    expect(asked).toHaveLength(MAX_CHAIN_ORIGINS);
    expect(events).toEqual([]);
  });
});
