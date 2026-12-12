import { useEffect, useState } from 'react';
import { API_KEY_SHAPE, MAX_API_KEY_LENGTH } from '../../../shared/channels';
import type { AiModelId, AiSettings } from '../../../shared/ipc';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { useOverlay } from '../../components/overlay';
import { closeSettings, setSettings } from './ask-store';
import './settings.css';

function KeyField({
  hasKey,
  value,
  onChange,
}: {
  hasKey: boolean;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="settings-field">
      <label className="settings-label" htmlFor="ai-key">
        Anthropic API key
      </label>
      <input
        id="ai-key"
        className="input"
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={hasKey ? 'A key is saved. Paste a new one to replace it.' : 'sk-ant-…'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="settings-help">
        <Icon name="lock" size={12} />
        Saved in your system keychain. Xray never shows it again.
      </p>
      <p className="settings-help">Get a key at console.anthropic.com, under API keys.</p>
    </div>
  );
}

function ModelChoice({
  settings,
  value,
  onChange,
}: {
  settings: AiSettings;
  value: AiModelId;
  onChange: (m: AiModelId) => void;
}) {
  return (
    <fieldset className="settings-field">
      <legend className="settings-label">Model</legend>
      {settings.models.map((m) => (
        <label key={m.id} className="settings-radio">
          <input
            type="radio"
            name="ai-model"
            checked={value === m.id}
            onChange={() => onChange(m.id)}
          />
          <span>
            {m.label}
            <span className="settings-note"> · {m.note}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function useSave(settings: AiSettings) {
  const [key, setKey] = useState('');
  const [model, setModel] = useState(settings.model);
  const [error, setError] = useState<string>();
  const run = async (work: () => Promise<AiSettings>, close: boolean) => {
    try {
      setSettings(await work());
      setKey('');
      setError(undefined);
      if (close) closeSettings();
    } catch (e) {
      setError(`Could not save the settings. ${errorText(e)}`);
    }
  };
  const save = () => {
    const trimmed = key.trim();
    if (trimmed && (!API_KEY_SHAPE.test(trimmed) || trimmed.length > MAX_API_KEY_LENGTH)) {
      setError('That does not look like an API key. Copy it again from the Anthropic Console.');
      return;
    }
    void run(() => api.saveAiSettings({ key: trimmed || undefined, model }), true);
  };
  const removeKey = () => void run(() => api.removeAiKey(), false);
  return { key, setKey, model, setModel, error, save, removeKey };
}

function DialogHead() {
  return (
    <div className="modal-head">
      <div>
        <h2 id="ai-settings-title" className="settings-title">
          Claude settings
        </h2>
        <p className="settings-sub">
          Ask Claude about a recording with your own Anthropic API key.
        </p>
      </div>
      <button className="btn btn-ghost btn-icon" onClick={closeSettings} aria-label="Close">
        <Icon name="close" />
      </button>
    </div>
  );
}

function DialogFoot({
  hasKey,
  onRemoveKey,
  onSave,
}: {
  hasKey: boolean;
  onRemoveKey: () => void;
  onSave: () => void;
}) {
  return (
    <div className="settings-foot">
      {hasKey && (
        <button className="btn btn-ghost settings-remove" onClick={onRemoveKey}>
          Remove key
        </button>
      )}
      <button className="btn btn-ghost" onClick={closeSettings}>
        Cancel
      </button>
      <button className="btn btn-primary" onClick={onSave}>
        Save
      </button>
    </div>
  );
}

/** The Claude settings: the API key (write only) and the model. */
export function SettingsDialog({ settings }: { settings: AiSettings }) {
  const form = useSave(settings);
  useOverlay();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeSettings();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && closeSettings()}
    >
      <div
        className="modal fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-settings-title"
      >
        <DialogHead />
        <div className="modal-body settings-body">
          <KeyField hasKey={settings.hasKey} value={form.key} onChange={form.setKey} />
          <ModelChoice settings={settings} value={form.model} onChange={form.setModel} />
          {form.error && (
            <p className="ask-error" role="alert">
              {form.error}
            </p>
          )}
        </div>
        <DialogFoot hasKey={settings.hasKey} onRemoveKey={form.removeKey} onSave={form.save} />
      </div>
    </div>
  );
}
