import { useEffect, useState, type FormEvent } from 'react';
import type { LiveState } from '../../../shared/ipc';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { shortcut } from '../../format';
import { useStore } from '../../state/store';

function NavButtons({ live }: { live: LiveState }) {
  return (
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
  );
}

function AddressForm({ live }: { live: LiveState }) {
  const { toast } = useStore();
  const [address, setAddress] = useState(live.url);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing && live.url) setAddress(live.url);
  }, [live.url, editing]);

  async function go(e: FormEvent) {
    e.preventDefault();
    setEditing(false);
    try {
      await api.navigate(address);
    } catch (err) {
      toast('critical', errorText(err));
    }
  }

  return (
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
  );
}

/** What the stop and discard buttons need from the recording screen. */
export interface StopControls {
  stopping: boolean;
  confirmDiscard: boolean;
  stop: () => Promise<void>;
  cancel: () => Promise<void>;
  resetDiscard: () => void;
}

function StopButtons({ stopping, confirmDiscard, stop, cancel, resetDiscard }: StopControls) {
  return (
    <div className="record-bar-right no-drag">
      <button
        className={confirmDiscard ? 'btn btn-danger' : 'btn btn-ghost'}
        onClick={() => void cancel()}
        onBlur={resetDiscard}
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
  );
}

/** The bar above the recorded browser: timer, navigation, address and stop buttons. */
export function RecordBar({
  live,
  elapsed,
  controls,
}: {
  live: LiveState;
  elapsed: string;
  controls: StopControls;
}) {
  return (
    <div className="record-bar drag">
      <div className="record-bar-left no-drag">
        <span className="rec-badge mono" aria-label={`Recording for ${elapsed}`}>
          <span className="rec-badge-dot" />
          REC {elapsed}
        </span>
        {live.mode === 'restricted' && (
          <span className="chip chip-warning">
            <Icon name="shield" size={13} />
            Restricted
          </span>
        )}
      </div>
      {live.browserKind === 'chrome' ? (
        // The Xray browser has its own window and its own address bar.
        <span className="record-bar-spacer" />
      ) : (
        <>
          <NavButtons live={live} />
          <AddressForm live={live} />
        </>
      )}
      <StopButtons {...controls} />
    </div>
  );
}
