import type { SessionKind } from '@xray/core';
import { canRecordAgain, sessionKindLabel } from '../chrome';
import { useEffect, useState } from 'react';
import { api, errorText } from '../../api';
import { Icon } from '../../components/Icon';
import { MenuButton, type MenuItem } from '../../components/MenuButton';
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

function RecordAgainButton({ id, sessionKind }: { id: string; sessionKind?: SessionKind }) {
  const { state, recordAgain } = useStore();
  const summary = state.recordings.find((r) => r.id === id);
  return (
    <button
      className="btn btn-sm"
      onClick={() => summary && void recordAgain(summary, sessionKind)}
      disabled={!summary || summary.imported || !canRecordAgain(sessionKind)}
      title={
        summary?.imported
          ? 'A shared copy has its addresses masked, so it cannot be recorded again.'
          : !canRecordAgain(sessionKind)
            ? 'To record this again, start a new recording in the Xray browser. Then use Compare.'
            : 'Record the same address again, then compare the new run with this one.'
      }
    >
      <Icon name="reload" size={14} />
      Record again
    </button>
  );
}

function useDelete(id: string) {
  const { dispatch, refresh, toast } = useStore();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setConfirm(false), [id]);

  async function remove() {
    if (!confirm) return setConfirm(true);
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
  return { confirm, remove, reset: () => setConfirm(false) };
}

/** The less used actions, behind "More". Delete asks once more before it deletes. */
function MoreActions({ id }: { id: string }) {
  const { state, dispatch, saveReport } = useStore();
  const del = useDelete(id);
  const canCompare = state.recordings.length > 1;
  const items: MenuItem[] = [
    {
      id: 'compare',
      label: 'Compare',
      icon: 'compare',
      disabled: !canCompare,
      hint: canCompare
        ? 'Line this run up with another one, step by step.'
        : 'Record or open a second run to compare with.',
      onSelect: () => dispatch({ type: 'picker', open: true }),
    },
    {
      id: 'report',
      label: 'Report',
      icon: 'file',
      hint: 'A Markdown report for a ticket: verdict, steps, findings. Secrets are hidden.',
      onSelect: () => void saveReport(id),
    },
    {
      id: 'delete',
      label: del.confirm ? 'Click again to delete' : 'Delete recording',
      icon: 'trash',
      danger: true,
      keepOpen: !del.confirm,
      onSelect: () => void del.remove(),
    },
  ];
  return (
    <MenuButton label="More" items={items} onClose={del.reset}>
      <Icon name="more" size={18} />
    </MenuButton>
  );
}

function ReviewActions({ id, sessionKind }: { id: string; sessionKind?: SessionKind }) {
  const { exportCurrent } = useStore();
  return (
    <div className="review-actions no-drag">
      <RecordAgainButton id={id} sessionKind={sessionKind} />
      <button
        className="btn btn-sm"
        onClick={() => void exportCurrent(id)}
        title="Save a copy with passwords, tokens and cookie values hidden, to send to someone."
      >
        <Icon name="share" size={14} />
        Share masked copy
      </button>
      <MoreActions id={id} />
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
          {recording.browserKind === 'chrome' && (
            <span
              className="chip"
              title="Recorded in the Xray browser: your installed Chrome, with its extensions."
            >
              {sessionKindLabel(recording.sessionKind)}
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
      <ReviewActions id={summary.id} sessionKind={recording.sessionKind} />
    </header>
  );
}
