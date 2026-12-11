import { describe, expect, it } from 'vitest';
import { FIXTURES, loadFixture, type FixtureName } from '../../test/fixtures';
import { bearerJwt } from '../decode';
import { buildStory } from '../story';
import { listApis, type ApiReport } from '.';

function run(name: FixtureName): ApiReport {
  const recording = loadFixture(name);
  return listApis(recording, buildStory(recording));
}

describe('listApis on real recordings', () => {
  it('shows a cross-site call that CORS blocked, and the page that made it', () => {
    const r = run('cors-missing-header');
    expect(r.totalCalls).toBe(1);
    const [host] = r.hosts;
    expect(host).toMatchObject({
      host: '127.0.0.1:4200',
      party: 'third',
      calledFrom: ['localhost:4100'],
      kinds: ['fetch'],
      calls: 1,
      failed: 1,
      corsErrors: 1,
    });
    expect(host?.endpoints[0]).toMatchObject({
      method: 'GET',
      pathTemplate: '/api/public',
      statuses: { failed: 1 },
      auth: ['none'],
    });
  });

  it('sees a bearer JWT on a call that was refused', () => {
    const recording = loadFixture('expired-token');
    const call = recording.exchanges.find((ex) => ex.resourceType === 'Fetch');
    expect(bearerJwt(call?.requestHeaders['authorization'])).not.toBeNull();
    const [host] = listApis(recording, buildStory(recording)).hosts;
    expect(host).toMatchObject({ host: 'localhost:4100', party: 'first', failed: 1 });
    expect(host?.endpoints[0]).toMatchObject({
      pathTemplate: '/api/me',
      statuses: { '401': 1 },
      auth: ['bearer-jwt'],
    });
  });

  it('sees cookie sign-in and ignores cookies the browser kept back', () => {
    const [host] = run('sso-subdomain-working').hosts;
    expect(host).toMatchObject({ host: 'app.acme.test:4103', calledFrom: ['app.acme.test:4103'] });
    expect(host?.endpoints[0]?.auth).toEqual(['cookie']);
  });

  it('lists nothing when the pages made no API calls', () => {
    // These recordings hold only page loads: the token is in a page address, not an API call.
    for (const name of ['token-in-url', 'storage-demo', 'saml-loop-staging'] as const) {
      expect(run(name)).toEqual({ hosts: [], totalCalls: 0 });
    }
  });

  it('never lists a page load as an API call', () => {
    for (const name of FIXTURES) {
      const recording = loadFixture(name);
      const types = new Map(recording.exchanges.map((ex) => [ex.id, ex.resourceType]));
      const ids = listApis(recording, buildStory(recording)).hosts.flatMap((h) =>
        h.endpoints.flatMap((e) => e.exchangeIds),
      );
      expect(ids.map((id) => types.get(id))).not.toContain('Document');
    }
  });
});
