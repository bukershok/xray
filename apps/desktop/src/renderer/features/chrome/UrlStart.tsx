import { useState, type FormEvent } from 'react';
import { Icon } from '../../components/Icon';

export function StartError({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className="start-error" role="alert">
      {text}
    </p>
  );
}

/** An address field with a start button, for the sessions that open a new window. */
export function UrlStart({
  busy,
  disabled,
  onStart,
}: {
  busy: boolean;
  disabled?: boolean;
  onStart: (url: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!url.trim()) {
      setError('Type the address where the problem starts, for example app.example.com/login.');
      return;
    }
    onStart(url);
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="chrome-url" className="visually-hidden">
        Web address
      </label>
      <div className="url-row">
        <span className="url-icon">
          <Icon name="globe" size={16} />
        </span>
        <input
          id="chrome-url"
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
        <button className="btn btn-primary start-btn" type="submit" disabled={busy || disabled}>
          <span className="rec-glyph" />
          {busy ? 'Starting…' : 'Start recording'}
        </button>
      </div>
      <StartError text={error} />
    </form>
  );
}
