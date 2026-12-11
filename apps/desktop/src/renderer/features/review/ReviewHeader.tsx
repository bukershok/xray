import { useEffect, useState } from 'react';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { formatDateTime, formatDuration, plural } from '../../format';
import { useStore } from '../../state/store';
import type { ReviewModel } from '../../../shared/ipc';

function Title({ id, name }: { id: string; name: string }) {
  const { refresh, open, toast } = useStore();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);

  async function save() {
    setEditing(false);
    const next = value.trim();
    if (!next || next === name) return setValue(name);
    try {
      await api.renameRecording(id, next);
      await refresh();
      await open(id);
    } catch (e) {
      toast('critical', `Could not rename. ${errorText(e)}`);
    }
  }

  if (editing) {
    return (
      <input
        className="input title-input"
        aria-label="Recording name"
        value={value}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
          if (e.key === 'Escape') {
            setValue(name);
            setEditing(false);
          }
        }}
      />
    );
  }
  return (
    <h1 className="review-title">
      <button className="title-btn" onClick={() => setEditing(true)} title="Rename">
        {name}
        <Icon name="pencil" size={14} />
      </button>
    </h1>
  );
}

function StatusChip({ review }: { review: ReviewModel }) {
  const { counts } = review.analysis;
  if (review.summary.status === 'problem') {
    return (
      <span className="chip chip-critical">
        <span className="mark mark-critical" />
        {plural(counts.critical, 'problem')}
      </span>
    );
  }
  if (review.summary.status === 'warning') {
    return (
      <span className="chip chip-warning">
        <span className="mark mark-warning" />
        {plural(counts.warning, 'warning')}
      </span>
    );
  }
  return (
    <span className="chip chip-good">
      <span className="mark mark-good" />
      No problems
    </span>
  );
}

function ReviewActions({ id }: { id: string }) {
  const { state, dispatch, exportCurrent, refresh, toast } = useStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setConfirmDelete(false), [id]);

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    try {
      await api.deleteRecording(id);
      await refresh();
      dispatch({ type: 'review', review: undefined });
      dispatch({ type: 'view', view: 'home' });
      toast('neutral', 'Recording deleted.');
    } catch (e) {
      toast('critical', `Could not delete the recording. ${errorText(e)}`);
    }
  }

  return (
    <div className="review-actions no-drag">
      <button
        className="btn btn-sm"
        onClick={() => dispatch({ type: 'picker', open: true })}
        disabled={state.recordings.length < 2}
      >
        <Icon name="compare" size={14} />
        Compare
      </button>
      <button className="btn btn-sm" onClick={() => void exportCurrent(id)}>
        <Icon name="share" size={14} />
        Share masked copy
      </button>
      <button
        className={confirmDelete ? 'btn btn-sm btn-danger' : 'btn btn-sm btn-ghost btn-icon'}
        onClick={() => void remove()}
        onBlur={() => setConfirmDelete(false)}
        aria-label="Delete recording"
      >
        <Icon name="trash" size={14} />
        {confirmDelete && 'Delete?'}
      </button>
    </div>
  );
}

/** Name, status and facts of the recording, and what you can do with it. */
export function ReviewHeader({ review }: { review: ReviewModel }) {
  const { summary, recording, analysis } = review;

  return (
    <header className="review-head drag">
      <div className="review-head-text no-drag">
        <div className="review-title-row">
          <Title id={summary.id} name={summary.name} />
          <StatusChip review={review} />
          {recording.masked && (
            <span className="chip chip-accent">
              <Icon name="lock" size={12} />
              Shared copy, values masked
            </span>
          )}
          {recording.mode === 'restricted' && (
            <span className="chip chip-warning">
              <Icon name="shield" size={12} />
              Restricted
            </span>
          )}
        </div>
        <p className="review-meta">
          {plural(analysis.story.steps.length, 'step')} ·{' '}
          {plural(recording.exchanges.length, 'request')} · {formatDuration(summary.durationMs)} ·{' '}
          {formatDateTime(recording.startedAt)}
        </p>
      </div>
      <ReviewActions id={summary.id} />
    </header>
  );
}
