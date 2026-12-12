import type { KeyboardEvent } from 'react';
import { isTyping } from '../../components/typing';
import type { PlaybackAction } from './playback';

const KEY_ACTIONS: Record<string, PlaybackAction> = {
  ' ': { type: 'toggle' },
  ArrowLeft: { type: 'prev' },
  ArrowRight: { type: 'next' },
};

/**
 * Space plays or pauses, ← and → step, while focus is in the map. Fields keep their own keys
 * (the scrubber uses the arrows itself), and Space still presses a focused control button.
 */
export function onPlaybackKey(
  e: KeyboardEvent<HTMLElement>,
  dispatch: (a: PlaybackAction) => void,
) {
  const action = KEY_ACTIONS[e.key];
  if (!action || e.metaKey || e.ctrlKey || e.altKey) return;
  if (isTyping(e.target)) return;
  const target = e.target instanceof Element ? e.target : undefined;
  if (e.key === ' ' && target?.closest('.playback-bar, .playback-notice')) return;
  // Stops Space from also pressing the focused map row.
  e.preventDefault();
  dispatch(action);
}
