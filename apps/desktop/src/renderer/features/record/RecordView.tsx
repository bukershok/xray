import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { formatDuration, plural, shortcut } from '../../format';
import { useStore } from '../../state/store';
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

export function RecordView() {
  const { state, dispatch, refresh, open, toast } = useStore();
  const live = state.live;
  const [address, setAddress] = useState(live?.url ?? '');
  const [editing, setEditing] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const browser = useBrowserBounds<HTMLDivElement>(!!live?.active && !state.comparePickerOpen);
  const stepsEnd = useRef<HTMLLIElement>(null);
  const elapsed = useElapsed(live?.startedAt);

  useEffect(() => {
    if (!editing && live?.url) setAddress(live.url);
  }, [live?.url, editing]);

  useEffect(() => {
    stepsEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [live?.steps.length]);

  async function stop() {
    setStopping(true);
    try {
      const summary = await api.stopCapture();
      await refresh();
      await open(summary.id);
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
      dispatch({ type: 'live', live: undefined });
      dispatch({ type: 'view', view: 'home' });
    } catch (e) {
      toast('critical', `Could not discard the recording. ${errorText(e)}`);
    }
  }

  async function go(e: FormEvent) {
    e.preventDefault();
    setEditing(false);
    try {
      await api.navigate(address);
    } catch (err) {
      toast('critical', errorText(err));
    }
  }

  useEffect(() => {
    return api.onMenu((cmd) => {
      if (cmd === 'stop') void stop();
    });
  }); // re-subscribe each render so stop() sees current state

  if (!live) {
    return (
      <div className="record-empty">
        <p>Starting the browser…</p>
      </div>
    );
  }

  const restricted = live.mode === 'restricted';
  const steps = live.steps.filter((s) => !s.repeatOf);
  const problems = steps.filter((s) => s.problem).length;

  return (
    <div className="record">
      <div className="record-bar drag">
        <div className="record-bar-left no-drag">
          <span className="rec-badge mono" aria-label={`Recording for ${elapsed}`}>
            <span className="rec-badge-dot" />
            REC {elapsed}
          </span>
          {restricted && (
            <span className="chip chip-warning">
              <Icon name="shield" size={13} />
              Restricted
            </span>
          )}
        </div>
        <div className="nav-buttons no-drag">
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => void api.back()}
            disabled={!live.canGoBack}
            aria-label="Back"
          >
            <Icon name="back" />
          </button>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => void api.forward()}
            disabled={!live.canGoForward}
            aria-label="Forward"
          >
            <Icon name="forward" />
          </button>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => void api.reload()}
            aria-label="Reload"
          >
            <Icon name="reload" />
          </button>
        </div>
        <form className="address no-drag" onSubmit={go}>
          <label htmlFor="address" className="visually-hidden">
            Address
          </label>
          <span className={live.loading ? 'address-state address-loading' : 'address-state'} />
          <input
            id="address"
            className="address-input mono"
            value={address}
            onFocus={(e) => {
              setEditing(true);
              e.currentTarget.select();
            }}
            onBlur={() => setEditing(false)}
            onChange={(e) => setAddress(e.target.value)}
            spellCheck={false}
          />
        </form>
        <div className="record-bar-right no-drag">
          <button
            className={confirmDiscard ? 'btn btn-danger' : 'btn btn-ghost'}
            onClick={() => void cancel()}
            onBlur={() => setConfirmDiscard(false)}
          >
            {confirmDiscard ? 'Discard recording?' : 'Discard'}
          </button>
          <button
            className="btn btn-primary"
            onClick={() => void stop()}
            disabled={stopping}
            title={`Stop and review (${shortcut('.')})`}
          >
            <Icon name="stop" size={14} />
            {stopping ? 'Analysing…' : 'Stop and review'}
          </button>
        </div>
      </div>

      <div className="record-body">
        <div className={restricted ? 'browser-frame browser-frame-restricted' : 'browser-frame'}>
          <div ref={browser} className="browser-slot" aria-label="Recorded browser" />
        </div>

        <aside className="live-rail" aria-label="Live story">
          <div className="live-head">
            <h2 className="live-title">Live story</h2>
            <span className="live-count mono">{plural(live.requestCount, 'request')}</span>
          </div>
          <div className="live-stats">
            <div className="stat">
              <span className="stat-n mono">{steps.length}</span>
              <span className="stat-l">steps</span>
            </div>
            <div className={problems ? 'stat stat-bad' : 'stat'}>
              <span className="stat-n mono">{problems}</span>
              <span className="stat-l">{problems === 1 ? 'problem' : 'problems'}</span>
            </div>
            <div className="stat">
              <span className="stat-n mono">
                {formatDuration(Date.now() - live.startedAt).replace(' s', 's')}
              </span>
              <span className="stat-l">elapsed</span>
            </div>
          </div>
          <ol className="live-steps scroll">
            {steps.length === 0 && (
              <li className="live-empty">Steps appear here as the page loads.</li>
            )}
            {steps.map((s) => (
              <li key={s.id} className="live-step fade-in">
                <span className={`live-n mono ${s.problem ? 'live-n-bad' : ''}`}>{s.index}</span>
                <span className="live-text">
                  <span className="live-step-title">{s.title}</span>
                  {s.notes
                    .filter((n) => n.tone === 'bad')
                    .slice(0, 1)
                    .map((n) => (
                      <span key={n.text} className="live-note">
                        {n.text}
                      </span>
                    ))}
                </span>
              </li>
            ))}
            {live.steps.length > steps.length && (
              <li className="live-loop">
                <Icon name="loop" size={14} />
                {plural(live.steps.length - steps.length, 'step')} repeated, so the page may be in a
                loop.
              </li>
            )}
            <li ref={stepsEnd} aria-hidden="true" />
          </ol>
          {live.blocked.length > 0 && (
            <div className="blocked">
              <p className="eyebrow">Blocked by Xray</p>
              {[...new Set(live.blocked)].slice(-4).map((b) => (
                <p key={b} className="blocked-item">
                  {b}
                </p>
              ))}
            </div>
          )}
          <p className="live-tip">Reproduce the problem, then press Stop and review.</p>
        </aside>
      </div>
    </div>
  );
}
