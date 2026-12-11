import { useMemo, useState } from 'react';
import type { Exchange, Story } from '@xray/core';
import './requests.css';

function RequestRow({
  e,
  stepIndex,
  selected,
  startedAt,
  onSelect,
}: {
  e: Exchange;
  stepIndex?: number;
  selected: boolean;
  startedAt: number;
  onSelect: (id: string) => void;
}) {
  const status = e.response?.status;
  const bad = (status ?? 0) >= 400 || (e.failure && !e.failure.canceled);
  return (
    <button
      role="listitem"
      className={selected ? 'req-row req-row-on' : 'req-row'}
      onClick={() => onSelect(e.id)}
    >
      <span className={bad ? 'req-status req-status-bad mono' : 'req-status mono'}>
        {status ?? (e.failure ? 'ERR' : '—')}
      </span>
      <span className="req-method mono">{e.method}</span>
      <span className="req-url mono">{e.url.replace(/^https?:\/\//, '')}</span>
      <span className="req-type">{e.resourceType}</span>
      <span className="req-step mono">{stepIndex !== undefined ? `#${stepIndex}` : ''}</span>
      <span className="req-time mono">+{((e.startedAt - startedAt) / 1000).toFixed(1)}s</span>
    </button>
  );
}

function useFiltered(exchanges: Exchange[], filter: string): Exchange[] {
  return useMemo(() => {
    const q = filter.trim().toLowerCase();
    return exchanges.filter(
      (e) =>
        !q ||
        e.url.toLowerCase().includes(q) ||
        e.resourceType.toLowerCase().includes(q) ||
        String(e.response?.status ?? '').includes(q),
    );
  }, [exchanges, filter]);
}

export function RequestsTable({
  exchanges,
  story,
  selectedId,
  startedAt,
  onSelect,
}: {
  exchanges: Exchange[];
  story: Story;
  selectedId?: string;
  startedAt: number;
  onSelect: (id: string) => void;
}) {
  const [filter, setFilter] = useState('');
  const steps = useMemo(() => new Map(story.steps.map((s) => [s.id, s.index])), [story]);
  const rows = useFiltered(exchanges, filter);

  return (
    <div className="requests">
      <div className="requests-bar">
        <label htmlFor="req-filter" className="visually-hidden">
          Filter requests
        </label>
        <input
          id="req-filter"
          className="input"
          placeholder="Filter by address, type or status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="requests-count mono">
          {rows.length} / {exchanges.length}
        </span>
      </div>
      <div className="requests-list scroll" role="list">
        {rows.map((e) => (
          <RequestRow
            key={e.id}
            e={e}
            stepIndex={steps.get(e.id)}
            selected={e.id === selectedId}
            startedAt={startedAt}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
