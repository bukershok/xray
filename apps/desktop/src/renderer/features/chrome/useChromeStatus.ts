import { useEffect, useState } from 'react';
import type { ChromeStatus } from '../../../shared/ipc';
import { api, errorText } from '../../api';

/** What the main process says about the Xray browser, kept up to date. */
export function useChromeStatus(): { status: ChromeStatus | undefined; error: string } {
  const [status, setStatus] = useState<ChromeStatus>();
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api.chromeStatus().then(
      (s) => alive && setStatus(s),
      (e) => alive && setError(errorText(e)),
    );
    const stop = api.onChrome((s) => alive && setStatus(s));
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return { status, error };
}
