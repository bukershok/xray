import { useEffect, useState } from 'react';
import type { InstalledExtension } from '../../../shared/ipc';
import { api, errorText } from '../../api';

/** How many permissions or sites one row shows before "and N more". */
const MAX_SHOWN = 6;

function short(items: string[]): string {
  const rest = items.length - MAX_SHOWN;
  return `${items.slice(0, MAX_SHOWN).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`;
}

function Row({ extension: e }: { extension: InstalledExtension }) {
  return (
    <li className="chrome-ext">
      <p className="chrome-ext-name">
        {e.name} <span className="mono chrome-picked-version">{e.version}</span>
        {e.byPolicy && <span className="chip chip-warning">Installed by your organization</span>}
        {!e.enabled && <span className="chip">Turned off</span>}
        <span className={e.incognito ? 'chip chip-good' : 'chip'}>
          {e.incognito ? 'Runs in Clean sessions' : 'Not in Clean sessions'}
        </span>
      </p>
      {e.sites.length > 0 && (
        <p className="chrome-access">
          <span className="chrome-access-label">May read and change</span>
          <span className="mono">{short(e.sites)}</span>
        </p>
      )}
      {e.permissions.length > 0 && (
        <p className="chrome-access">
          <span className="chrome-access-label">May use</span>
          <span className="mono">{short(e.permissions)}</span>
        </p>
      )}
    </li>
  );
}

/** The extensions of the Xray browser. Read-only: they are added and removed in Chrome itself. */
export function ExtensionsList({ running }: { running: boolean }) {
  const [list, setList] = useState<InstalledExtension[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api.chromeExtensions().then(
      (l) => alive && setList(l),
      (e) => alive && setError(errorText(e)),
    );
    return () => {
      alive = false;
    };
    // Chrome writes its settings file as it runs: read again when it opens or closes.
  }, [running]);

  if (error) return <p className="start-error">{error}</p>;
  if (!list) return null;
  return (
    <div className="chrome-exts">
      {list.length === 0 ? (
        <p className="chrome-note">
          No extensions yet. Open the Xray browser and add one from the Chrome Web Store, for
          example your password manager.
        </p>
      ) : (
        <ul className="chrome-ext-list">
          {list.map((e) => (
            <Row key={e.id} extension={e} />
          ))}
        </ul>
      )}
      <p className="chrome-note">
        To add or remove an extension, or to allow one in Incognito, use the Extensions page of the
        Xray browser. Chrome saves the list a few seconds after a change.
      </p>
    </div>
  );
}
