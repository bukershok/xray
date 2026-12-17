import { useEffect, useState } from 'react';
import type { SessionKind } from '@xray/core';
import type { ChromeStatus } from '../../../shared/ipc';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { Segmented } from '../../components/Segmented';
import { useStore } from '../../state/store';
import { ExtensionsList } from './ExtensionsList';
import { PickedCard } from './PickedCard';
import { SESSION_KINDS } from './session-kinds';
import { TabPicker } from './TabPicker';
import { StartError, UrlStart } from './UrlStart';
import { useChromeStatus } from './useChromeStatus';
import './chrome.css';

/** Runs one request to the main process, with a busy flag and the error as a sentence. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError('');
    try {
      await action();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

function Notes({ managed, hideAutomation }: { managed: boolean | null; hideAutomation: boolean }) {
  const { toast } = useStore();
  // Shown at once, then confirmed by the status the main process sends back.
  const [on, setOn] = useState(hideAutomation);
  useEffect(() => setOn(hideAutomation), [hideAutomation]);
  const save = (next: boolean) => {
    setOn(next);
    api.setHideAutomation(next).catch((e) => {
      setOn(hideAutomation);
      toast('critical', `Could not save the setting. ${errorText(e)}`);
    });
  };
  return (
    <>
      {managed && (
        <p className="chrome-note chrome-note-warning">
          <Icon name="alert" size={14} />
          Your organization manages Chrome on this computer. Its rules apply to the Xray browser
          too: it can add extensions there, and it may collect reports about it.
        </p>
      )}
      <label className="chrome-check">
        <input type="checkbox" checked={on} onChange={(e) => save(e.target.checked)} />
        <span>
          For sites that block automated browsers.
          <span className="chrome-check-help">
            Some sites, Google sign-in among them, refuse a browser that another program controls.
            With this on, the Xray browser does not tell sites about it. Chrome then shows a warning
            bar about an unsupported flag at every start. Used the next time the Xray browser opens.
          </span>
        </span>
      </label>
    </>
  );
}

type Run = (action: () => Promise<unknown>) => Promise<boolean>;

/** The part of the card that differs by session kind. */
function SessionBody({
  kind,
  status,
  busy,
  run,
}: {
  kind: SessionKind;
  status: ChromeStatus;
  busy: boolean;
  run: Run;
}) {
  const { dispatch } = useStore();
  const record = async (action: () => Promise<void>) => {
    if (await run(action)) dispatch({ type: 'view', view: 'record' });
  };
  if (kind === 'current') {
    return (
      <TabPicker
        status={status}
        busy={busy}
        onOpen={() => void run(() => api.openChrome())}
        onRecord={(tabId, reload) => void record(() => api.recordTab({ tabId, reload }))}
      />
    );
  }
  if (kind === 'clean') {
    return <UrlStart busy={busy} onStart={(url) => void record(() => api.recordClean({ url }))} />;
  }
  const pick = async () => {
    const result = await api.pickExtension();
    if (!result.picked && result.error) throw new Error(result.error);
  };
  return (
    <>
      <PickedCard picked={status.picked} onPick={() => void run(pick)} />
      <UrlStart
        busy={busy}
        disabled={!status.picked}
        onStart={(url) => void record(() => api.recordExtension({ url }))}
      />
      {status.managed && (
        <p className="chrome-note">
          On a managed Chrome, the extensions your organization installs are added to the throwaway
          browser too, so the extension is not fully alone.
        </p>
      )}
    </>
  );
}

/** Notes, the automation setting and the list of extensions of the everyday Xray browser. */
function BrowserExtras({ status }: { status: ChromeStatus }) {
  const [showExtensions, setShowExtensions] = useState(false);
  return (
    <>
      <Notes managed={status.managed} hideAutomation={status.hideAutomation} />
      <button
        className="btn btn-ghost chrome-toggle"
        type="button"
        aria-expanded={showExtensions}
        onClick={() => setShowExtensions(!showExtensions)}
      >
        <Icon name="list" size={14} />
        {showExtensions ? 'Hide extensions' : 'Extensions in the Xray browser'}
      </button>
      {showExtensions && <ExtensionsList running={status.running} />}
    </>
  );
}

/** Start a recording in the Xray browser: the installed Chrome, with extensions. */
export function ChromeStart() {
  const { status, error: statusError } = useChromeStatus();
  const [kind, setKind] = useState<SessionKind>('current');
  const { busy, error, setError, run } = useAction();

  if (!status) return <div className="start-card">{statusError || 'Looking for Chrome…'}</div>;
  if (!status.installed) {
    return (
      <div className="start-card">
        <p className="chrome-note">
          Google Chrome is not installed on this computer. The Xray browser uses your installed
          Chrome, with a profile of its own. Install Chrome, or record in the built-in browser.
        </p>
      </div>
    );
  }
  return (
    <div className="start-card">
      <Segmented
        label="Session"
        value={kind}
        onChange={(k) => {
          setKind(k);
          setError('');
        }}
        options={SESSION_KINDS.map(({ value, label }) => ({ value, label }))}
      />
      <p className="chrome-help">{SESSION_KINDS.find((k) => k.value === kind)?.help}</p>
      <SessionBody kind={kind} status={status} busy={busy} run={run} />
      <StartError text={error} />
      {kind !== 'throwaway' && <BrowserExtras status={status} />}
    </div>
  );
}
