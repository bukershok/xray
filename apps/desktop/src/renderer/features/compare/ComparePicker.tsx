import { useEffect, useState } from 'react';
import type { RecordingSummary } from '../../../shared/ipc';
import { Icon } from '../../components/Icon';
import { formatDateTime } from '../../format';
import { useStore } from '../../state/store';
import './picker.css';

/** Chooses the second recording. The run with problems is shown first, whichever one is open. */
export function ComparePicker() {
  const { state, dispatch, runCompare } = useStore();
  const base = state.recordings.find((r) => r.id === state.selectedId);
  const others = state.recordings.filter((r) => r.id !== state.selectedId);
  const [choice, setChoice] = useState<string | undefined>(
    others.find((r) => r.status === 'ok')?.id ?? others[0]?.id,
  );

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
          <button className="btn btn-ghost btn-icon" onClick={close} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body scroll">
          <div className="picker-base">
            <span className="eyebrow">This run</span>
            <span className="picker-base-name">{base.name}</span>
          </div>
          <p className="eyebrow picker-label">Compare with</p>
          <div className="picker-list" role="radiogroup" aria-label="Compare with">
            {others.map((r: RecordingSummary) => (
              <button
                key={r.id}
                role="radio"
                aria-checked={choice === r.id}
                className={choice === r.id ? 'picker-item picker-item-on' : 'picker-item'}
                onClick={() => setChoice(r.id)}
                onDoubleClick={() => void runCompare(base.id, r.id)}
              >
                <span
                  className={`mark ${r.status === 'problem' ? 'mark-critical' : r.status === 'warning' ? 'mark-warning' : 'mark-good'}`}
                />
                <span className="picker-text">
                  <span className="picker-name">{r.name}</span>
                  <span className="picker-meta">
                    {r.host} · {formatDateTime(r.startedAt)}
                  </span>
                </span>
                {choice === r.id && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
        </div>
        <div className="picker-foot">
          <button className="btn btn-ghost" onClick={close}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!choice}
            onClick={() => choice && void runCompare(base.id, choice)}
          >
            Compare
          </button>
        </div>
      </div>
    </div>
  );
}
