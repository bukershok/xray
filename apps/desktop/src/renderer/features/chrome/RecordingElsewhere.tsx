import type { LiveState } from '../../../shared/ipc';
import { Icon } from '../../components/Icon';
import { sessionKindLabel } from './session-kinds';

/** Shown in place of the built-in page while a recording runs in the Xray browser's window. */
export function RecordingElsewhere({ live }: { live: LiveState }) {
  return (
    <div className="chrome-live">
      <span className="chrome-live-icon">
        <Icon name={live.ended ? 'alert' : 'record'} size={22} />
      </span>
      <h2 className="chrome-live-title">
        {live.ended ? 'The recorded tab was closed' : 'Recording in the Xray browser'}
      </h2>
      <p className="chrome-live-text">
        {live.ended
          ? 'Nothing more is recorded. Press Stop and review to keep what was recorded so far.'
          : 'Use the site in the Xray browser window until the problem happens. Then come back here and press Stop and review.'}
      </p>
      <p className="chrome-live-meta">
        <span className="chip chip-accent">{sessionKindLabel(live.sessionKind)}</span>
        <span className="mono chrome-live-url" title={live.url}>
          {live.title || live.url}
        </span>
      </p>
      {live.sessionKind !== 'throwaway' && (
        <p className="chrome-note">
          Xray records this tab and the windows it opens. Your other tabs are not recorded.
        </p>
      )}
    </div>
  );
}
