import { useEffect, useState } from 'react';
import { api, errorText } from '../../api';
import { useOverlayOpen } from '../../components/overlay';
import { useStore } from '../../state/store';
import { RecordingElsewhere } from '../chrome';
import { LiveRail } from './LiveRail';
import { RecordBar, type StopControls } from './RecordBar';
import { useBrowserBounds } from './useBrowserBounds';
import './record.css';

function useElapsed(startedAt: number | undefined): string {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!startedAt) return '00:00';
  const s = Math.max(0, Math.floor((now - startedAt) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function useStopControls(): StopControls {
  const { state, dispatch, refresh, open, runCompare, toast } = useStore();
  const [stopping, setStopping] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  async function stop() {
    setStopping(true);
    try {
      const summary = await api.stopCapture();
      await refresh();
      const before = state.rerunOf;
      dispatch({ type: 'rerun', of: undefined });
      if (before) await runCompare(before, summary.id);
      else await open(summary.id);
    } catch (e) {
      toast('critical', `Could not stop the recording. ${errorText(e)}`);
    } finally {
      setStopping(false);
    }
  }

  async function cancel() {
    if (!confirmDiscard) return setConfirmDiscard(true);
    try {
      await api.cancelCapture();
      dispatch({ type: 'rerun', of: undefined });
      dispatch({ type: 'live', live: undefined });
      dispatch({ type: 'view', view: 'home' });
    } catch (e) {
      toast('critical', `Could not discard the recording. ${errorText(e)}`);
    }
  }

  useEffect(() => {
    return api.onMenu((cmd) => {
      if (cmd === 'stop') void stop();
    });
  }); // re-subscribe each render so stop() sees current state

  return { stopping, confirmDiscard, stop, cancel, resetDiscard: () => setConfirmDiscard(false) };
}

export function RecordView() {
  const { state } = useStore();
  const live = state.live;
  // Dialogs and menus are drawn in the window, under the recorded page: hide the page meanwhile.
  const overlay = useOverlayOpen();
  const inApp = live?.browserKind !== 'chrome';
  const browser = useBrowserBounds<HTMLDivElement>(!!live?.active && !overlay && inApp);
  const elapsed = useElapsed(live?.startedAt);
  const controls = useStopControls();

  if (!live) {
    return (
      <div className="record-empty">
        <p>Starting the browser…</p>
      </div>
    );
  }

  const restricted = live.mode === 'restricted';

  return (
    <div className="record">
      <RecordBar live={live} elapsed={elapsed} controls={controls} />
      <div className="record-body">
        {inApp ? (
          <div className={restricted ? 'browser-frame browser-frame-restricted' : 'browser-frame'}>
            <div ref={browser} className="browser-slot" aria-label="Recorded browser" />
          </div>
        ) : (
          <RecordingElsewhere live={live} />
        )}
        <LiveRail live={live} />
      </div>
    </div>
  );
}
