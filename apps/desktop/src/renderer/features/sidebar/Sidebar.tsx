import { useMemo, useState } from 'react';
import type { RecordingSummary } from '../../../shared/ipc';
import { Icon, Logo } from '../../components/Icon';
import { statusMark } from '../../components/status';
import { dayGroup, formatClock, plural, shortcut } from '../../format';
import { useStore } from '../../state/store';
import { SettingsButton } from '../ask';
import { openSheet } from '../commands';
import './sidebar.css';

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
      <span className={statusMark(r.status)} />
      <span className="rec-text">
        <span className="rec-name" title={r.name}>
          {r.name}
        </span>
        <span className="rec-meta">
          {r.imported ? 'Shared · ' : ''}
          {plural(r.stepCount, 'step')} · {formatClock(r.startedAt)}
        </span>
      </span>
    </button>
  );
}

/** Recordings that match the search, grouped by day. */
function useGroups(recordings: RecordingSummary[], query: string) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = recordings.filter(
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
  }, [recordings, query]);
}

function SidebarActions({
  onNew,
  query,
  onQuery,
}: {
  onNew: () => void;
  query: string;
  onQuery: (q: string) => void;
}) {
  const { state } = useStore();
  const live = state.live?.active;
  return (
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
      <div className="search">
        <Icon name="search" size={14} />
        <input
          className="search-input"
          aria-label="Search recordings"
          placeholder="Search recordings"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <button
          type="button"
          className="kbd search-kbd"
          onClick={() => openSheet('commands')}
          title="Command menu: every action, tab and recording"
          aria-label={`Open the command menu (${shortcut('K')})`}
        >
          {shortcut('K')}
        </button>
      </div>
    </div>
  );
}

function RecordingList({ query }: { query: string }) {
  const { state, open } = useStore();
  const groups = useGroups(state.recordings, query);
  return (
    <div className="rec-list scroll">
      {groups.length === 0 && (
        <p className="rec-empty">
          {query
            ? 'No recordings match. Search looks at the name, the site and the result.'
            : 'Your recordings will appear here. Start one with New recording.'}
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
  );
}

export function Sidebar({ onNew }: { onNew: () => void }) {
  const { importFile } = useStore();
  const [query, setQuery] = useState('');

  return (
    <nav className="sidebar" aria-label="Recordings">
      <div className="sidebar-top drag">
        <div className="brand">
          <Logo size={22} />
          <span>Xray</span>
        </div>
      </div>
      <SidebarActions onNew={onNew} query={query} onQuery={setQuery} />
      <RecordingList query={query} />
      <div className="sidebar-foot">
        <button className="btn btn-ghost btn-sm foot-btn" onClick={() => void importFile()}>
          <Icon name="import" size={14} />
          Open shared recording
        </button>
        <SettingsButton className="btn btn-ghost btn-sm foot-btn" />
        <p className="foot-note">
          <Icon name="lock" size={13} />
          Recordings stay on this computer, encrypted.
        </p>
      </div>
    </nav>
  );
}
