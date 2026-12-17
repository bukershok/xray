import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { RecordingMode } from '@xray/core';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { statusMark } from '../../components/status';
import { Segmented } from '../../components/Segmented';
import { useStore } from '../../state/store';
import { ChromeStart } from '../chrome';
import './home.css';

const MODE_HELP: Record<RecordingMode, string> = {
  normal:
    'A fresh, empty browser for your own apps and test accounts. Nothing from your daily browser is used.',
  restricted:
    'For sites you do not trust. Blocks this computer and your local network, other apps, downloads and every permission.',
};

const STEPS = [
  {
    n: '1',
    title: 'Reproduce',
    text: 'Use the site as you normally would, until the problem happens.',
  },
  {
    n: '2',
    title: 'Read the story',
    text: 'Xray turns every redirect, cookie and token into plain steps.',
  },
  {
    n: '3',
    title: 'Fix or share',
    text: 'See the cause and the fix, or send a copy with secrets removed.',
  },
];

function useStartCapture(url: string, mode: RecordingMode) {
  const { dispatch } = useStore();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function start(e: FormEvent) {
    e.preventDefault();
    if (!url.trim()) {
      setError('Type the address where the problem starts, for example app.example.com/login.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.startCapture({ url, mode });
      dispatch({ type: 'view', view: 'record' });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return { error, setError, busy, start };
}

function ModeRow({
  mode,
  onChange,
}: {
  mode: RecordingMode;
  onChange: (m: RecordingMode) => void;
}) {
  return (
    <div className="mode-row">
      <Segmented
        label="Browser mode"
        value={mode}
        onChange={onChange}
        options={[
          { value: 'normal', label: 'Normal' },
          { value: 'restricted', label: 'Restricted' },
        ]}
      />
      <p className="mode-help">
        {mode === 'restricted' && <Icon name="shield" size={14} />}
        {MODE_HELP[mode]}
      </p>
    </div>
  );
}

function StartForm() {
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<RecordingMode>('normal');
  const { error, setError, busy, start } = useStartCapture(url, mode);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);

  return (
    <form
      className={mode === 'restricted' ? 'start-card start-card-restricted' : 'start-card'}
      onSubmit={start}
      noValidate
    >
      <label htmlFor="start-url" className="visually-hidden">
        Web address
      </label>
      <div className="url-row">
        <span className="url-icon">
          <Icon name="globe" size={16} />
        </span>
        <input
          id="start-url"
          ref={input}
          className="url-input"
          placeholder="app.example.com/login"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError('');
          }}
          spellCheck={false}
          autoComplete="off"
        />
        <button className="btn btn-primary start-btn" type="submit" disabled={busy}>
          <span className="rec-glyph" />
          {busy ? 'Starting…' : 'Start recording'}
        </button>
      </div>
      {error && (
        <p className="start-error" role="alert">
          {error}
        </p>
      )}
      <ModeRow mode={mode} onChange={setMode} />
    </form>
  );
}

function HowSteps() {
  return (
    <ol className="how">
      {STEPS.map((s) => (
        <li key={s.n} className="how-step">
          <span className="how-n mono">{s.n}</span>
          <span>
            <span className="how-title">{s.title}</span>
            <span className="how-text">{s.text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Recent recordings shown on the start page. */
const MAX_RECENT = 4;

function RecentList() {
  const { state, open } = useStore();
  const recent = state.recordings.slice(0, MAX_RECENT);
  if (recent.length === 0) return null;
  return (
    <section className="recent">
      <h2 className="eyebrow">Recent</h2>
      <div className="recent-grid">
        {recent.map((r) => (
          <button key={r.id} className="recent-card" onClick={() => void open(r.id)}>
            <span className={statusMark(r.status)} />
            <span className="recent-text">
              <span className="recent-name" title={r.name}>
                {r.name}
              </span>
              <span className="recent-headline" title={r.headline}>
                {r.headline}
              </span>
            </span>
            <Icon name="arrowRight" size={15} />
          </button>
        ))}
      </div>
    </section>
  );
}

type Where = 'built-in' | 'chrome';

const WHERE_HELP: Record<Where, string> = {
  'built-in':
    'A fresh, locked-down browser inside Xray. Nothing is kept after the recording. No extensions.',
  chrome:
    'Your installed Chrome, with a profile only Xray uses, in its own window. Extensions work there, for example your password manager. You can browse freely and record a tab at any moment.',
};

export function HomeView() {
  const [where, setWhere] = useState<Where>('built-in');
  return (
    <div className="home scroll">
      <div className="home-inner fade-in">
        <header className="home-head">
          <p className="eyebrow">New recording</p>
          <h1 className="home-title">What should we look at?</h1>
          <p className="home-lead">
            Open the page where the problem starts. Xray records everything the session does and
            explains it.
          </p>
        </header>
        <div className="where-row">
          <Segmented
            label="Where to record"
            value={where}
            onChange={setWhere}
            options={[
              { value: 'built-in', label: 'Built-in browser' },
              { value: 'chrome', label: 'Xray browser' },
            ]}
          />
          <p className="where-help">{WHERE_HELP[where]}</p>
        </div>
        {where === 'built-in' ? <StartForm /> : <ChromeStart />}
        <HowSteps />
        <RecentList />
      </div>
    </div>
  );
}
