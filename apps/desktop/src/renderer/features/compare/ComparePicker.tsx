import { useEffect, useState } from 'react';
import type { RecordingSummary } from '../../../shared/ipc';
import { Icon } from '../../components/Icon';
import { useOverlay } from '../../components/overlay';
import { statusMark } from '../../components/status';
import { formatDateTime } from '../../format';
import { useStore } from '../../state/store';
import './picker.css';

function PickerHead({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-head">
      <div>
        <h2 id="picker-title" className="picker-title">
          Compare with another run
        </h2>
        <p className="picker-sub">
          Xray lines up both runs step by step and shows the first difference that matters, for
          example a cookie setting or a missing step.
        </p>
      </div>
      <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
        <Icon name="close" />
      </button>
    </div>
  );
}

function PickerItem({
  r,
  on,
  onChoose,
  onCompare,
}: {
  r: RecordingSummary;
  on: boolean;
  onChoose: () => void;
  onCompare: () => void;
}) {
  return (
    <button
      role="radio"
      aria-checked={on}
      className={on ? 'picker-item picker-item-on' : 'picker-item'}
      onClick={onChoose}
      onDoubleClick={onCompare}
    >
      <span className={statusMark(r.status)} />
      <span className="picker-text">
        <span className="picker-name">{r.name}</span>
        <span className="picker-meta">
          {r.host} · {formatDateTime(r.startedAt)}
        </span>
      </span>
      {on && <Icon name="check" size={16} />}
    </button>
  );
}

function PickerFoot({
  choice,
  onClose,
  onCompare,
}: {
  choice?: string;
  onClose: () => void;
  onCompare: () => void;
}) {
  return (
    <div className="picker-foot">
      <button className="btn btn-ghost" onClick={onClose}>
        Cancel
      </button>
      <button className="btn btn-primary" disabled={!choice} onClick={onCompare}>
        Compare
      </button>
    </div>
  );
}

/** Chooses the second recording. The run with problems is shown first, whichever one is open. */
export function ComparePicker() {
  const { state, dispatch, runCompare } = useStore();
  const base = state.recordings.find((r) => r.id === state.selectedId);
  const others = state.recordings.filter((r) => r.id !== state.selectedId);
  const [choice, setChoice] = useState<string | undefined>(
    others.find((r) => r.status === 'ok')?.id ?? others[0]?.id,
  );
  useOverlay();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && dispatch({ type: 'picker', open: false });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  if (!base) return null;
  const close = () => dispatch({ type: 'picker', open: false });

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal fade-in" role="dialog" aria-modal="true" aria-labelledby="picker-title">
        <PickerHead onClose={close} />
        <div className="modal-body scroll">
          <div className="picker-base">
            <span className="eyebrow">This run</span>
            <span className="picker-base-name">{base.name}</span>
          </div>
          <p className="eyebrow picker-label">Compare with</p>
          <div className="picker-list" role="radiogroup" aria-label="Compare with">
            {others.map((r: RecordingSummary) => (
              <PickerItem
                key={r.id}
                r={r}
                on={choice === r.id}
                onChoose={() => setChoice(r.id)}
                onCompare={() => void runCompare(base.id, r.id)}
              />
            ))}
          </div>
        </div>
        <PickerFoot
          choice={choice}
          onClose={close}
          onCompare={() => choice && void runCompare(base.id, choice)}
        />
      </div>
    </div>
  );
}
