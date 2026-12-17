import { useState } from 'react';
import type { ChromeStatus, ChromeTab } from '../../../shared/ipc';
import { Icon } from '../../components/Icon';

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function TabRow({ tab, busy, onRecord }: { tab: ChromeTab; busy: boolean; onRecord: () => void }) {
  return (
    <li className="chrome-tab">
      <span className="chrome-tab-icon">
        <Icon name="globe" size={15} />
      </span>
      <span className="chrome-tab-text">
        <span className="chrome-tab-title" title={tab.title}>
          {tab.title || hostOf(tab.url)}
        </span>
        <span className="chrome-tab-host mono" title={tab.url}>
          {hostOf(tab.url)}
        </span>
      </span>
      <button className="btn btn-primary" type="button" disabled={busy} onClick={onRecord}>
        <span className="rec-glyph" />
        Record
      </button>
    </li>
  );
}

/** "My session": the open tabs of the Xray browser, each with a Record button. */
export function TabPicker({
  status,
  busy,
  onOpen,
  onRecord,
}: {
  status: ChromeStatus;
  busy: boolean;
  onOpen: () => void;
  onRecord: (tabId: string, reload: boolean) => void;
}) {
  const [reload, setReload] = useState(true);
  if (!status.running) {
    return (
      <div className="chrome-empty">
        <p>The Xray browser is closed.</p>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={onOpen}>
          {busy ? 'Opening…' : 'Open the Xray browser'}
        </button>
      </div>
    );
  }
  if (status.tabs.length === 0) {
    return (
      <div className="chrome-empty">
        <p>Open a page in the Xray browser window. It will show up here.</p>
      </div>
    );
  }
  return (
    <>
      <ul className="chrome-tabs">
        {status.tabs.map((tab) => (
          <TabRow key={tab.id} tab={tab} busy={busy} onRecord={() => onRecord(tab.id, reload)} />
        ))}
      </ul>
      <label className="chrome-check">
        <input type="checkbox" checked={reload} onChange={(e) => setReload(e.target.checked)} />
        <span>
          Load the page again when the recording starts.
          <span className="chrome-check-help">
            The recording then begins with the page itself. Turn this off to keep what you typed
            into the page.
          </span>
        </span>
      </label>
    </>
  );
}
