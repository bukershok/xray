import { useEffect, useMemo, useReducer, type RefObject } from 'react';
import type { Story } from '@xray/core';
import {
  buildFrames,
  initialPlayback,
  playbackReducer,
  shownRows,
  stepDelay,
  type PlaybackFrame,
} from './playback';

/** Playback of one story: the state machine plus the clock that moves it on. */
export function usePlayback(story: Story) {
  const frames = useMemo(() => buildFrames(story.steps), [story]);
  const [state, dispatch] = useReducer(playbackReducer, frames.length, initialPlayback);

  // Another recording opened in the same view: start over with its steps.
  useEffect(() => dispatch({ type: 'reset', count: frames.length }), [frames]);

  useEffect(() => {
    if (state.status !== 'playing') return;
    const timer = setTimeout(() => dispatch({ type: 'tick' }), stepDelay(state.speed));
    return () => clearTimeout(timer);
  }, [state.status, state.at, state.speed]);

  const active = state.status !== 'idle';
  const frame: PlaybackFrame | undefined = active ? frames[state.at] : undefined;
  const shown = useMemo(
    () => (active ? shownRows(frames, state.at) : undefined),
    [active, frames, state.at],
  );
  return { state, dispatch, frames, frame, shown };
}

export type Playback = ReturnType<typeof usePlayback>;

/** Keeps the row of the current step in view. `at` moves it again on each loop round. */
export function useFollowRow(
  area: RefObject<HTMLElement | null>,
  rowId: string | undefined,
  at: number,
): void {
  useEffect(() => {
    if (!rowId) return;
    const row = area.current?.querySelector(`[data-step="${CSS.escape(rowId)}"]`);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row?.scrollIntoView({
      block: 'center',
      inline: 'nearest',
      behavior: still ? 'auto' : 'smooth',
    });
  }, [area, rowId, at]);
}
