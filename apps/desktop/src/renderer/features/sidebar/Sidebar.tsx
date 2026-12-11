import { useMemo, useState } from 'react';
import type { RecordingSummary } from '../../../shared/ipc';
import { Icon, Logo } from '../../components/Icon';
import { dayGroup, formatClock, plural, shortcut } from '../../format';
import { useStore } from '../../state/store';
import './sidebar.css';

const STATUS_MARK: Record<RecordingSummary['status'], string> = {
  problem: 'mark-critical',
  warning: 'mark-warning',
  ok: 'mark-good',
};

function RecordingItem({
  r,
  active,
  onOpen,
}: {
  r: RecordingSummary;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      className={active ? 'rec-item rec-item-on' : 'rec-item'}
      onClick={onOpen}
      aria-current={active}
    >
      <span className={`mark ${STATUS_MARK[r.status]}`} />
      <span className="rec-text">
        <span className="rec-name">{r.name}</span>
        <span className="rec-meta">
          {r.imported ? 'Shared · ' : ''}
          {plural(r.stepCount, 'step')} · {formatClock(r.startedAt)}
        </span>
      </span>
    </button>
  );
}

export function Sidebar({ onNew }: { onNew: () => void }) {
  const { state, open, importFile } = useStore();
  const [query, setQuery] = useState('');
  const live = state.live?.active;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = state.recordings.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.host.toLowerCase().includes(q) ||
        r.headline.toLowerCase().includes(q),
    );
    const out = new Map<string, RecordingSummary[]>();
    for (const r of list) {
      const g = dayGroup(r.startedAt);
      out.set(g, [...(out.get(g) ?? []), r]);
    }
    return [...out.entries()];
  }, [state.recordings, query]);

  return (
    <nav className="sidebar" aria-label="Recordings">
      <div className="sidebar-top drag">
        <div className="brand">
          <Logo size={22} />
          <span>Xray</span>
        </div>
      </div>

      <div className="sidebar-actions">
        {live ? (
          <button className="btn live-pill" onClick={onNew}>
            <span className="live-dot" />
            Recording in progress
          </button>
        ) : (
          <button className="btn btn-primary new-btn" onClick={onNew}>
            <Icon name="plus" size={15} />
            New recording
            <span className="kbd new-kbd">{shortcut('N')}</span>
          </button>
        )}
        <label className="search">
          <Icon name="search" size={14} />
          <span className="visually-hidden">Search recordings</span>
          <input
            className="search-input"
            placeholder="Search recordings"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div className="rec-list scroll">
        {groups.length === 0 && (
          <p className="rec-empty">
            {query ? 'No recordings match.' : 'Your recordings will appear here.'}
          </p>
        )}
        {groups.map(([group, items]) => (
          <section key={group} className="rec-group">
            <h2 className="eyebrow rec-group-title">{group}</h2>
            {items.map((r) => (
              <RecordingItem
                key={r.id}
                r={r}
                active={
                  state.selectedId === r.id && (state.view === 'review' || state.view === 'compare')
                }
                onOpen={() => void open(r.id)}
              />
            ))}
          </section>
        ))}
      </div>

      <div className="sidebar-foot">
        <button className="btn btn-ghost btn-sm foot-btn" onClick={() => void importFile()}>
          <Icon name="import" size={14} />
          Open shared recording
        </button>
        <p className="foot-note">
          <Icon name="lock" size={13} />
          Recordings stay on this computer, encrypted.
        </p>
      </div>
    </nav>
  );
}
