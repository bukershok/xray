import { describe, expect, it } from 'vitest';
import { findLoops, isStuckLoop, loopCoverage } from './loops';

/** Steps as `key status`, the way the story builder keys them. */
function stuckLoop(steps: Array<[string, number]>) {
  const keys = steps.map(([k, status]) => `${k} ${status}`);
  const withStatus = steps.map(([, status]) => ({ status }));
  return findLoops(keys).find((l) => isStuckLoop(l, withStatus, loopCoverage(l, keys)));
}

describe('loops', () => {
  it('does not call two wrong passwords and then the right one a loop', () => {
    const wrong: Array<[string, number]> = [
      ['GET /login', 200],
      ['POST /login -> /login', 302],
    ];
    const loop = stuckLoop([
      ...wrong,
      ...wrong,
      ['GET /login', 200],
      ['POST /login -> /home', 302],
      ['GET /home', 200],
    ]);
    expect(loop).toBeUndefined();
  });

  it('finds a sign-in loop even when a longer run of failing calls follows it', () => {
    const round: Array<[string, number]> = [
      ['GET app/dashboard', 302],
      ['GET idp/login', 302],
      ['GET app/callback', 302],
    ];
    const poll: Array<[string, number]> = Array.from({ length: 8 }, () => [
      'GET app/api/poll',
      401,
    ]);
    const loop = stuckLoop([...round, ...round, ...round, ...poll]);
    expect(loop).toMatchObject({ firstIndex: 1, length: 3, times: 3 });
  });

  it('counts only full rounds', () => {
    const keys = ['a', 'b', 'a', 'b', 'a'];
    expect(findLoops(keys)[0]).toMatchObject({ length: 2, times: 2 });
  });
});
