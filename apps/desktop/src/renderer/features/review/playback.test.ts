import { describe, expect, it } from 'vitest';
import {
  buildFrames,
  initialPlayback,
  playbackReducer,
  shownRows,
  stepDelay,
  STEP_MS,
  type PlaybackAction,
  type PlaybackState,
} from './playback';

const run = (state: PlaybackState, ...actions: PlaybackAction[]) =>
  actions.reduce(playbackReducer, state);

const steps = (...repeats: (number | undefined)[]) =>
  repeats.map((repeatOf, i) => ({ id: `s${i + 1}`, index: i + 1, repeatOf }));

describe('buildFrames', () => {
  it('gives one frame per step, each on its own row, with no rounds', () => {
    const frames = buildFrames(steps(undefined, undefined, undefined));
    expect(frames).toEqual([
      { stepId: 's1', rowId: 's1' },
      { stepId: 's2', rowId: 's2' },
      { stepId: 's3', rowId: 's3' },
    ]);
  });

  it('draws repeats on the row they repeat and numbers the rounds', () => {
    // 1 opens; 2 and 3 loop three times; 4 and 5 are 2 and 3 again, then 6 and 7.
    const frames = buildFrames(steps(undefined, undefined, undefined, 2, 3, 2, 3));
    expect(frames.map((f) => f.rowId)).toEqual(['s1', 's2', 's3', 's2', 's3', 's2', 's3']);
    expect(frames[0]?.round).toBeUndefined();
    expect(frames[1]?.round).toEqual({ n: 1, total: 3 });
    expect(frames[4]?.round).toEqual({ n: 2, total: 3 });
    expect(frames[6]?.round).toEqual({ n: 3, total: 3 });
  });

  it('counts a partial last round, so it never says round 3 of 2', () => {
    // Two full rounds of 2 and 3, then step 2 once more when the recording stopped.
    const frames = buildFrames(steps(undefined, undefined, undefined, 2, 3, 2));
    expect(frames[5]?.round).toEqual({ n: 3, total: 3 });
    expect(frames[4]?.round).toEqual({ n: 2, total: 3 });
  });

  it('handles an empty story', () => {
    expect(buildFrames([])).toEqual([]);
  });
});

describe('shownRows', () => {
  it('shows only the rows reached so far', () => {
    const frames = buildFrames(steps(undefined, undefined, undefined, 2));
    expect([...shownRows(frames, 0)]).toEqual(['s1']);
    expect([...shownRows(frames, 3)]).toEqual(['s1', 's2', 's3']);
  });
});

describe('playbackReducer', () => {
  const idle = initialPlayback(3);

  it('starts idle, with the full map showing', () => {
    expect(idle).toEqual({ status: 'idle', at: 0, speed: 1, count: 3 });
  });

  it('plays from the first step and ends after the last one', () => {
    const playing = run(idle, { type: 'play' });
    expect(playing).toMatchObject({ status: 'playing', at: 0 });
    const last = run(playing, { type: 'tick' }, { type: 'tick' });
    expect(last).toMatchObject({ status: 'playing', at: 2 });
    // The last step gets its full time on screen before playback ends.
    expect(run(last, { type: 'tick' })).toMatchObject({ status: 'ended', at: 2 });
  });

  it('starts again from the first step when played after the end', () => {
    const ended = run(idle, { type: 'play' }, { type: 'seek', at: 2 }, { type: 'tick' });
    expect(ended.status).toBe('ended');
    expect(run(ended, { type: 'play' })).toMatchObject({ status: 'playing', at: 0 });
  });

  it('pauses and resumes where it was', () => {
    const paused = run(idle, { type: 'play' }, { type: 'tick' }, { type: 'pause' });
    expect(paused).toMatchObject({ status: 'paused', at: 1 });
    expect(run(paused, { type: 'tick' })).toEqual(paused);
    expect(run(paused, { type: 'toggle' })).toMatchObject({ status: 'playing', at: 1 });
    expect(run(paused, { type: 'toggle' }, { type: 'toggle' }).status).toBe('paused');
  });

  it('steps forward and back, pausing, and stops at both ends', () => {
    const first = run(idle, { type: 'next' });
    expect(first).toMatchObject({ status: 'paused', at: 0 });
    expect(run(first, { type: 'prev' }).at).toBe(0);
    const end = run(first, { type: 'next' }, { type: 'next' }, { type: 'next' });
    expect(end).toMatchObject({ status: 'paused', at: 2 });
    expect(run(idle, { type: 'play' }, { type: 'tick' }, { type: 'prev' })).toMatchObject({
      status: 'paused',
      at: 0,
    });
  });

  it('seeks inside the story and keeps playing if it was playing', () => {
    expect(run(idle, { type: 'seek', at: 9 })).toMatchObject({ status: 'paused', at: 2 });
    expect(run(idle, { type: 'seek', at: -4 }).at).toBe(0);
    expect(run(idle, { type: 'play' }, { type: 'seek', at: 1 })).toMatchObject({
      status: 'playing',
      at: 1,
    });
  });

  it('changes speed, and a faster speed means a shorter step', () => {
    expect(run(idle, { type: 'speed', speed: 2 }).speed).toBe(2);
    expect(stepDelay(1)).toBe(STEP_MS);
    expect(stepDelay(2)).toBe(STEP_MS / 2);
    expect(stepDelay(0.5)).toBe(STEP_MS * 2);
  });

  it('restarts from the first step, and stop goes back to the full map', () => {
    const middle = run(idle, { type: 'next' }, { type: 'next' });
    expect(run(middle, { type: 'restart' })).toMatchObject({ status: 'playing', at: 0 });
    expect(run(middle, { type: 'stop' })).toMatchObject({ status: 'idle', at: 0 });
  });

  it('resets for another story and keeps the chosen speed', () => {
    const fast = run(idle, { type: 'speed', speed: 2 }, { type: 'play' }, { type: 'tick' });
    expect(run(fast, { type: 'reset', count: 7 })).toEqual({
      status: 'idle',
      at: 0,
      speed: 2,
      count: 7,
    });
  });

  it('does nothing when there are no steps', () => {
    const empty = initialPlayback(0);
    for (const type of ['play', 'next', 'prev', 'restart'] as const) {
      expect(run(empty, { type })).toEqual(empty);
    }
  });
});
