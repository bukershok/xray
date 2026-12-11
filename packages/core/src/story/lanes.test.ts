import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { buildStory } from './build';
import { buildLanes } from './lanes';

describe('buildLanes', () => {
  it('draws the sign-in across two hosts as hops between their lanes', () => {
    const { lanes, hops } = buildLanes(buildStory(loadFixture('sso-subdomain-working')));
    expect(lanes.map((l) => l.host)).toEqual(['app.acme.test:4103', 'auth.acme.test:4103']);
    // Opened the app, sent to auth, two password posts on auth, back to the app.
    expect(hops.map((h) => [h.from, h.to])).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ]);
  });

  it('starts a background call from the page that made it', () => {
    const { lanes, hops } = buildLanes(buildStory(loadFixture('cors-missing-header')));
    const call = hops.find((h) => h.kind === 'call')!;
    expect(lanes[call.from]!.host).toBe('localhost:4100');
    expect(lanes[call.to]!.host).toBe('127.0.0.1:4200');
    expect(call.problem).toBe(true);
  });

  it('labels each lane with the role of its site', () => {
    const { lanes } = buildLanes(buildStory(loadFixture('saml-loop-staging')));
    expect(lanes.map((l) => l.role)).toEqual(['app', 'login']);
  });
});
