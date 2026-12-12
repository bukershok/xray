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
      <span className="req-url mono" title={e.url}>
        {e.url.replace(/^https?:\/\//, '')}
      </span>
      <span className="req-type">{e.resourceType}</span>
      <span className="req-step mono">{stepIndex !== undefined ? `#${stepIndex}` : ''}</span>
      <span className="req-time mono">+{((e.startedAt - startedAt) / 1000).toFixed(1)}s</span>
    </button>
  );
}

const API_TYPES = new Set(['Fetch', 'XHR', 'WebSocket', 'EventSource']);
const FAILED_FROM = 400;

/** Quick filters: each keeps the requests a person usually looks for first. */
const KINDS = {
  all: { label: 'All', keep: () => true },
  pages: { label: 'Pages', keep: (e: Exchange) => e.resourceType === 'Document' },
  api: { label: 'API calls', keep: (e: Exchange) => API_TYPES.has(e.resourceType) },
  failed: {
    label: 'Failed',
    keep: (e: Exchange) =>
      (e.response?.status ?? 0) >= FAILED_FROM || (!!e.failure && !e.failure.canceled),
  },
  sent: { label: 'Sent data', keep: (e: Exchange) => !!e.postData },
} as const;
type Kind = keyof typeof KINDS;

function useFiltered(exchanges: Exchange[], filter: string, kind: Kind): Exchange[] {
  return useMemo(() => {
    const q = filter.trim().toLowerCase();
    const matches = (e: Exchange) =>
      !q ||
      e.url.toLowerCase().includes(q) ||
      e.method.toLowerCase() === q ||
      e.resourceType.toLowerCase().includes(q) ||
      String(e.response?.status ?? '').includes(q);
    return exchanges.filter((e) => KINDS[kind].keep(e) && matches(e));
  }, [exchanges, filter, kind]);
}

function KindButtons({ kind, onChange }: { kind: Kind; onChange: (k: Kind) => void }) {
  return (
    <div className="req-kinds" role="group" aria-label="Show">
      {(Object.keys(KINDS) as Kind[]).map((k) => (
        <button
          key={k}
          type="button"
          className={k === kind ? 'chip req-kind req-kind-on' : 'chip req-kind'}
          aria-pressed={k === kind}
          onClick={() => onChange(k)}
        >
          {KINDS[k].label}
        </button>
      ))}
    </div>
  );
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
  const [kind, setKind] = useState<Kind>('all');
  const steps = useMemo(() => new Map(story.steps.map((s) => [s.id, s.index])), [story]);
  const rows = useFiltered(exchanges, filter, kind);

  return (
    <div className="requests">
      <div className="requests-bar">
        <label htmlFor="req-filter" className="visually-hidden">
          Filter requests
        </label>
        <input
          id="req-filter"
          className="input"
          placeholder="Filter by address, method, type or status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <KindButtons kind={kind} onChange={setKind} />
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
