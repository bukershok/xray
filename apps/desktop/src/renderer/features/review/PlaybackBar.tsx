import { Icon } from '../../components/Icon';
import { SPEEDS, type PlaybackAction, type PlaybackState } from './playback';
import type { VideoExport } from './useVideoExport';

function StepButtons({
  state,
  dispatch,
}: {
  state: PlaybackState;
  dispatch: (a: PlaybackAction) => void;
}) {
  const playing = state.status === 'playing';
  return (
    <>
      <button
        className="btn btn-ghost btn-icon btn-sm"
        onClick={() => dispatch({ type: 'prev' })}
        aria-label="Step back"
        title="Step back (←)"
      >
        <Icon name="back" size={16} />
      </button>
      <button
        className="btn btn-primary btn-sm playback-play"
        onClick={() => dispatch({ type: 'toggle' })}
        title="Play or pause (Space)"
      >
        {playing ? 'Pause' : 'Play'}
      </button>
      <button
        className="btn btn-ghost btn-icon btn-sm"
        onClick={() => dispatch({ type: 'next' })}
        aria-label="Step forward"
        title="Step forward (→)"
      >
        <Icon name="forward" size={16} />
      </button>
    </>
  );
}

function Scrubber({
  state,
  dispatch,
}: {
  state: PlaybackState;
  dispatch: (a: PlaybackAction) => void;
}) {
  const idle = state.status === 'idle';
  return (
    <>
      <input
        type="range"
        className="playback-scrub"
        min={1}
        max={Math.max(state.count, 1)}
        value={idle ? 1 : state.at + 1}
        onChange={(e) => dispatch({ type: 'seek', at: Number(e.target.value) - 1 })}
        aria-label="Go to step"
      />
      <span className="playback-count mono" aria-live="polite">
        {idle ? `${state.count} steps` : `Step ${state.at + 1} of ${state.count}`}
      </span>
    </>
  );
}

function Speeds({
  state,
  dispatch,
}: {
  state: PlaybackState;
  dispatch: (a: PlaybackAction) => void;
}) {
  return (
    <div className="playback-speeds" role="group" aria-label="Speed">
      {SPEEDS.map((speed) => (
        <button
          key={speed}
          className={speed === state.speed ? 'playback-speed playback-speed-on' : 'playback-speed'}
          aria-pressed={speed === state.speed}
          onClick={() => dispatch({ type: 'speed', speed })}
        >
          {speed}×
        </button>
      ))}
    </div>
  );
}

/** One line on what the video will show, asked before recording starts. */
const ENCODER_TEXT = {
  starting: 'Getting the video recorder ready…',
  ready: '',
  failed: 'The video recorder did not start. Close the notice and try again.',
} as const;

function VideoNotice({ video }: { video: VideoExport }) {
  const ready = video.encoder === 'ready';
  return (
    <div className="playback-notice" role="alertdialog" aria-label="Save as video">
      <Icon name="eye" size={14} />
      <span>
        The video shows site names and step titles. Secret values are hidden. It plays from step 1;
        press Esc to stop.
        {!ready && <span className="playback-notice-status"> {ENCODER_TEXT[video.encoder]}</span>}
      </span>
      <button className="btn btn-primary btn-sm" onClick={video.begin} disabled={!ready} autoFocus>
        Start recording
      </button>
      <button className="btn btn-ghost btn-sm" onClick={video.dismiss}>
        Cancel
      </button>
    </div>
  );
}

/** Play, step, speed and the scrubber for the flow map, plus saving it as a video. */
export function PlaybackBar({
  state,
  dispatch,
  teaching,
  onTeaching,
  video,
}: {
  state: PlaybackState;
  dispatch: (a: PlaybackAction) => void;
  teaching: boolean;
  onTeaching: (on: boolean) => void;
  video: VideoExport;
}) {
  if (video.phase === 'notice') return <VideoNotice video={video} />;
  return (
    <div className="playback-bar" role="toolbar" aria-label="Playback">
      <StepButtons state={state} dispatch={dispatch} />
      <Scrubber state={state} dispatch={dispatch} />
      <Speeds state={state} dispatch={dispatch} />
      <label className="playback-teach">
        <input type="checkbox" checked={teaching} onChange={(e) => onTeaching(e.target.checked)} />
        Teaching captions
      </label>
      {state.status !== 'idle' && (
        <button className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'stop' })}>
          Full map
        </button>
      )}
      <button
        className="btn btn-sm"
        onClick={video.ask}
        disabled={state.count === 0 || video.phase !== 'off'}
      >
        <Icon name="record" size={14} />
        Save as video
      </button>
    </div>
  );
}
