import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { api, errorText } from '../../api';
import { useStore } from '../../state/store';
import type { PlaybackAction } from './playback';
import type { Playback } from './usePlayback';
import {
  captureOwnWindow,
  recordRegion,
  warmUpEncoder,
  type RegionRecording,
} from './video-recorder';

/** off → notice (what the video shows) → recording (plays from step 1) → saving → off. */
export type VideoPhase = 'off' | 'notice' | 'recording' | 'saving';
/** Whether the video encoder has started: until then a recording would come out empty. */
export type EncoderState = 'starting' | 'ready' | 'failed';

/** The last step stays on screen this long before the video ends. */
const END_HOLD_MS = 1500;
const ESCAPE_TEXT = 'Recording stopped. No video was saved.';

type ShowToast = ReturnType<typeof useStore>['toast'];

/** What every step of saving a video shares. */
interface Session {
  setPhase: (phase: VideoPhase) => void;
  dispatch: (action: PlaybackAction) => void;
  toast: ShowToast;
  stream: RefObject<MediaStream | undefined>;
  recording: RefObject<RegionRecording | undefined>;
  /** Bumped on every stop, so a start still waiting for the system knows it is not wanted. */
  run: RefObject<number>;
  /** Stops the capture and the recording, if any. */
  release: () => void;
}

/** Two frames: the presentation layout is on screen before the first frame is recorded. */
function afterPaint(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

function useSession(setPhase: Session['setPhase'], dispatch: Session['dispatch']): Session {
  const { toast } = useStore();
  const stream = useRef<MediaStream | undefined>(undefined);
  const recording = useRef<RegionRecording | undefined>(undefined);
  const run = useRef(0);
  const release = useCallback(() => {
    run.current++;
    recording.current?.cancel();
    recording.current = undefined;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = undefined;
  }, []);
  return { setPhase, dispatch, toast, stream, recording, run, release };
}

/** Ends without a video, and says why. */
function endWithout(s: Session, message: string, tone: 'neutral' | 'critical'): void {
  s.release();
  s.setPhase('off');
  s.dispatch({ type: 'stop' });
  s.toast(tone, message);
}

async function begin(s: Session, stage: RefObject<HTMLElement | null>): Promise<void> {
  const id = ++s.run.current;
  // The clean layout, on step 1, goes up in the same click, so the first frame is already it.
  s.setPhase('recording');
  s.dispatch({ type: 'seek', at: 0 });
  try {
    // Before any other wait: the system allows this only right after a click.
    const stream = await captureOwnWindow();
    if (id !== s.run.current) return stream.getTracks().forEach((t) => t.stop());
    s.stream.current = stream;
    await afterPaint();
    const region = () => stage.current?.getBoundingClientRect() ?? new DOMRect();
    const rec = await recordRegion(stream, region, (problem) =>
      endWithout(s, `${problem} No video was saved.`, 'critical'),
    );
    if (id !== s.run.current) return rec.cancel();
    s.recording.current = rec;
    s.dispatch({ type: 'restart' });
  } catch (e) {
    if (id !== s.run.current) return;
    endWithout(s, `Could not record the video. ${errorText(e)} Try again.`, 'critical');
  }
}

async function save(s: Session, name: string): Promise<void> {
  const rec = s.recording.current;
  s.recording.current = undefined;
  if (!rec) return;
  try {
    const data = await rec.finish();
    s.setPhase('saving');
    s.dispatch({ type: 'stop' });
    const result = await api.saveVideo({ suggestedName: name, data });
    if (result.saved) s.toast('good', `Video saved: ${result.path}`);
  } catch (e) {
    s.toast('critical', `Could not save the video. ${errorText(e)}`);
  } finally {
    s.release();
    s.setPhase('off');
  }
}

/** Saves the flow map, played from the start, as a video of the `stage` element. */
export function useVideoExport(
  playback: Playback,
  stage: RefObject<HTMLElement | null>,
  name: string,
) {
  const [phase, setPhase] = useState<VideoPhase>('off');
  const s = useSession(setPhase, playback.dispatch);
  const encoder = useEncoderWarmUp(phase === 'notice');
  const ended = phase === 'recording' && playback.state.status === 'ended';

  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(() => void save(s, name), END_HOLD_MS);
    return () => clearTimeout(timer);
  }, [ended]);
  useEscape(phase === 'recording', () => endWithout(s, ESCAPE_TEXT, 'neutral'));
  // Leaving the map while recording drops the recording.
  useEffect(() => s.release, [s.release]);

  return {
    phase,
    encoder,
    ask: () => {
      playback.dispatch({ type: 'pause' });
      setPhase('notice');
    },
    dismiss: () => setPhase('off'),
    begin: () => void begin(s, stage),
  };
}

/** Starts the video encoder while the notice is open, so the recording is not empty. */
function useEncoderWarmUp(asking: boolean): EncoderState {
  const [state, setState] = useState<EncoderState>('starting');
  useEffect(() => {
    if (!asking || state === 'ready') return;
    let wanted = true;
    setState('starting');
    void warmUpEncoder(() => wanted).then((ok) => {
      if (wanted) setState(ok ? 'ready' : 'failed');
    });
    return () => {
      wanted = false;
    };
  }, [asking]);
  return state;
}

function useEscape(active: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onEscape();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}

export type VideoExport = ReturnType<typeof useVideoExport>;
