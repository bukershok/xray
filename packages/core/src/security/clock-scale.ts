// The time scale of the session clock. The recording itself is short (seconds or minutes) and the
// lifetimes can be hours or years, so one straight scale would squash everything to one edge.
import { describeLifetime } from '../decode';
import type { ClockTick } from './types';

const MS_PER_SECOND = 1000;
const MINUTE_MS = 60 * MS_PER_SECOND;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** The recording takes this share of the width, at a straight scale. */
const RECORDING_SHARE = 0.3;
/** The time after the recording is shown for at least this long... */
const MIN_HORIZON_MS = HOUR_MS;
/** ...and at most this long. Longer lifetimes stop at the right edge. */
const MAX_HORIZON_MS = DAY_MS;
/** After the recording, each step of the squeezed scale is counted in these units. */
const SQUEEZE_UNIT_MS = MINUTE_MS;
/** Marks for "1 minute later" and "1 hour later", if they fit before the edge. */
const TICK_SPANS_MS = [MINUTE_MS, HOUR_MS];
/** A mark this close to the edge would overlap the edge's own label. */
const MIN_TICK_GAP = 0.1;

export interface ClockScale {
  /** Where a time sits, from 0 to 1; clipped when it lies past the right edge. */
  place: (at: number) => { at: number; clipped: boolean };
  now: number;
  ticks: ClockTick[];
  text: string;
}

function squeezed(afterEnd: number, horizon: number): number {
  return Math.log1p(afterEnd / SQUEEZE_UNIT_MS) / Math.log1p(horizon / SQUEEZE_UNIT_MS);
}

function spanWords(ms: number): string {
  return describeLifetime(Math.max(1, Math.round(ms / MS_PER_SECOND)));
}

function ticksFor(horizon: number, place: ClockScale['place']): ClockTick[] {
  const edge = horizon >= MAX_HORIZON_MS ? `${spanWords(horizon)} or more` : spanWords(horizon);
  const marks = TICK_SPANS_MS.filter((span) => span < horizon)
    .map((span) => ({ at: place(span).at, label: `+${spanWords(span)}` }))
    .filter((t) => 1 - t.at >= MIN_TICK_GAP);
  return [
    { at: 0, label: 'Start' },
    { at: RECORDING_SHARE, label: 'End of recording' },
    ...marks,
    { at: 1, label: `+${edge}` },
  ];
}

/**
 * A scale from the start of the recording to the latest end shown. The recording is drawn to
 * scale; after it, time is squeezed (logarithmic), and anything past one day stops at the edge.
 */
export function clockScale(startedAt: number, endedAt: number, latestEnd?: number): ClockScale {
  const length = Math.max(endedAt - startedAt, 1);
  const wanted = (latestEnd ?? endedAt) - endedAt;
  const horizon = Math.min(Math.max(wanted, MIN_HORIZON_MS), MAX_HORIZON_MS);
  const place = (t: number) => {
    if (t <= endedAt) {
      return { at: (RECORDING_SHARE * Math.max(t - startedAt, 0)) / length, clipped: false };
    }
    const after = t - endedAt;
    if (after >= horizon) return { at: 1, clipped: after > horizon };
    return {
      at: RECORDING_SHARE + (1 - RECORDING_SHARE) * squeezed(after, horizon),
      clipped: false,
    };
  };
  const longer = horizon >= MAX_HORIZON_MS ? ' Anything that lasts longer stops at the edge.' : '';
  const text = `Up to "End of recording" the scale is even. After it, time is squeezed so short and long lifetimes both fit: the right edge is ${spanWords(horizon)} after the recording ended.${longer}`;
  // Ticks after the end are offsets from it, so place them from the end of the recording.
  const fromEnd = (span: number) => place(endedAt + span);
  return { place, now: RECORDING_SHARE, ticks: ticksFor(horizon, fromEnd), text };
}
