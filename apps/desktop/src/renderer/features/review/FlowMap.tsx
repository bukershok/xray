import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useOverlay } from '../../components/overlay';
import { MapGrid, type MapProps } from './MapGrid';
import { stepDelay, type PlaybackAction, type Speed } from './playback';
import { onPlaybackKey } from './playback-keys';
import { PlaybackBar } from './PlaybackBar';
import { PlaybackCaption } from './PlaybackCaption';
import { useFollowRow, usePlayback } from './usePlayback';
import { useVideoExport } from './useVideoExport';
import { VIDEO_HEIGHT, VIDEO_WIDTH } from './video-recorder';
import './playback.css';

const VIDEO_RATIO = VIDEO_WIDTH / VIDEO_HEIGHT;
const noop = () => undefined;

/** Animation lengths follow the speed; the recorded layout takes the video's shape. */
function wrapStyle(speed: Speed): CSSProperties {
  return { '--step-ms': `${stepDelay(speed)}ms`, '--video-ratio': VIDEO_RATIO } as CSSProperties;
}

/** "Play map" from the command menu: start playing and take the keys (Space, ← and →). */
function useAutoplay(
  autoplay: boolean,
  dispatch: (a: PlaybackAction) => void,
  stage: RefObject<HTMLDivElement | null>,
  done: () => void,
) {
  useEffect(() => {
    if (!autoplay) return;
    dispatch({ type: 'play' });
    stage.current?.focus();
    done();
  }, [autoplay, dispatch, stage, done]);
}

interface Autoplay {
  autoplay?: boolean;
  onAutoplayed?: () => void;
}

/** The flow map with playback: steps appear one by one with a caption, or as a video. */
export function FlowMap({ autoplay = false, onAutoplayed, ...props }: MapProps & Autoplay) {
  const { story, severities } = props;
  const playback = usePlayback(story);
  const { state, frame, dispatch } = playback;
  const [teaching, setTeaching] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const video = useVideoExport(playback, stage, `flow-map-${story.steps[0]?.host ?? 'recording'}`);
  const step = frame && story.steps.find((s) => s.id === frame.stepId);
  const presenting = video.phase === 'recording';
  useFollowRow(stage, frame?.rowId, state.at);
  useOverlay(presenting);
  useAutoplay(autoplay, dispatch, stage, onAutoplayed ?? noop);

  const content = (
    <div
      ref={stage}
      className={presenting ? 'map-wrap map-presenting' : 'map-wrap'}
      style={wrapStyle(state.speed)}
      onKeyDown={(e) => onPlaybackKey(e, dispatch)}
      tabIndex={-1}
    >
      {!presenting && (
        <PlaybackBar
          state={state}
          dispatch={dispatch}
          teaching={teaching}
          onTeaching={setTeaching}
          video={video}
        />
      )}
      <MapGrid
        {...props}
        selectedId={presenting ? undefined : props.selectedId}
        shown={playback.shown}
        nowRowId={frame?.rowId}
        at={state.at}
      />
      {step && frame && (
        <PlaybackCaption
          step={step}
          frame={frame}
          severity={severities.get(step.id)}
          teaching={teaching}
        />
      )}
      {presenting && <span className="map-watermark">Recorded with Xray</span>}
    </div>
  );
  // While recording, the map sits above everything else in the window, so nothing around it
  // (the step details, the sidebar, messages) can reach the video.
  return presenting ? createPortal(content, document.body) : content;
}
