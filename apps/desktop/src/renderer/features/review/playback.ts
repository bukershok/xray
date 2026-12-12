// Playback of the flow map: which step is showing, and what the buttons do. Pure, so it can be
// tested without a window. Time is driven from outside by 'tick' actions.
import type { Step } from '@xray/core';

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

/** How long one step stays on screen at normal speed. */
export const STEP_MS = 2000;

export interface Round {
  n: number;
  total: number;
}

/** One moment of playback: a step of the story, drawn on the map row it belongs to. */
export interface PlaybackFrame {
  stepId: string;
  /** The map row: a repeated step is drawn on the row of the step it repeats. */
  rowId: string;
  /** Set for steps on a row that ran more than once (a loop). */
  round?: Round;
}

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'ended';

export interface PlaybackState {
  status: PlaybackStatus;
  /** Index of the current frame. Means nothing while idle. */
  at: number;
  speed: Speed;
  count: number;
}

export type PlaybackAction =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'seek'; at: number }
  | { type: 'tick' }
  | { type: 'speed'; speed: Speed }
  | { type: 'restart' }
  | { type: 'stop' }
  | { type: 'reset'; count: number };

/**
 * One frame per step, in story order. The total of rounds comes from the frames themselves:
 * the story's loop counts only full rounds, and a partial last round still needs a number.
 */
export function buildFrames(steps: Pick<Step, 'id' | 'index' | 'repeatOf'>[]): PlaybackFrame[] {
  const idByIndex = new Map(steps.map((s) => [s.index, s.id]));
  const rows = steps.map((s) => (s.repeatOf ? (idByIndex.get(s.repeatOf) ?? s.id) : s.id));
  const runs = new Map<string, number>();
  for (const row of rows) runs.set(row, (runs.get(row) ?? 0) + 1);
  const total = Math.max(0, ...runs.values());
  const seen = new Map<string, number>();
  return steps.map((s, i) => {
    const rowId = rows[i] ?? s.id;
    const n = (seen.get(rowId) ?? 0) + 1;
    seen.set(rowId, n);
    const looped = (runs.get(rowId) ?? 0) > 1;
    return looped ? { stepId: s.id, rowId, round: { n, total } } : { stepId: s.id, rowId };
  });
}

/** The map rows reached by frame `at`. Rows of later steps stay hidden. */
export function shownRows(frames: PlaybackFrame[], at: number): Set<string> {
  return new Set(frames.slice(0, at + 1).map((f) => f.rowId));
}

export function stepDelay(speed: Speed): number {
  return STEP_MS / speed;
}

export function initialPlayback(count: number): PlaybackState {
  return { status: 'idle', at: 0, speed: 1, count };
}

function clamp(at: number, count: number): number {
  return Math.min(Math.max(at, 0), Math.max(count - 1, 0));
}

function play(state: PlaybackState): PlaybackState {
  if (state.count === 0) return state;
  // Play after the end, or from the full map, starts again from the first step.
  const fresh = state.status === 'idle' || state.status === 'ended';
  return { ...state, status: 'playing', at: fresh ? 0 : state.at };
}

function move(state: PlaybackState, by: number): PlaybackState {
  if (state.count === 0) return state;
  const at = state.status === 'idle' ? 0 : clamp(state.at + by, state.count);
  return { ...state, status: 'paused', at };
}

function tick(state: PlaybackState): PlaybackState {
  if (state.status !== 'playing') return state;
  if (state.at >= state.count - 1) return { ...state, status: 'ended' };
  return { ...state, at: state.at + 1 };
}

function seek(state: PlaybackState, at: number): PlaybackState {
  if (state.count === 0) return state;
  const status = state.status === 'playing' ? 'playing' : 'paused';
  return { ...state, status, at: clamp(at, state.count) };
}

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case 'play':
      return play(state);
    case 'pause':
      return state.status === 'playing' ? { ...state, status: 'paused' } : state;
    case 'toggle':
      return state.status === 'playing' ? { ...state, status: 'paused' } : play(state);
    case 'next':
      return move(state, 1);
    case 'prev':
      return move(state, -1);
    case 'seek':
      return seek(state, action.at);
    case 'tick':
      return tick(state);
    case 'speed':
      return { ...state, speed: action.speed };
    case 'restart':
      return state.count === 0 ? state : { ...state, status: 'playing', at: 0 };
    case 'stop':
      return { ...state, status: 'idle', at: 0 };
    case 'reset':
      return { ...initialPlayback(action.count), speed: state.speed };
  }
}
