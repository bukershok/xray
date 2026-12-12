import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../components/Icon';
import { statusMark } from '../../components/status';
import { useStore } from '../../state/store';
import { buildCommands, type Command, type CommandGroup } from './commands';
import { matchScore } from './match';
import { closeSheet } from './sheet-store';
import { useDialog } from './useDialog';
import './commands.css';

interface Found {
  group: CommandGroup;
  items: Command[];
}

/** Commands that match the search, best first, in groups ordered by their best match. */
function search(commands: Command[], query: string): Found[] {
  const scored = commands
    .map((c) => ({
      c,
      score: matchScore(query, `${c.label} ${c.detail ?? ''} ${c.keywords ?? ''}`),
    }))
    .filter((x): x is { c: Command; score: number } => x.score !== null);
  // Labels count most: a match in the label outranks one found only in the extra words.
  const ranked = scored
    .map((x) => ({ ...x, score: x.score + (matchScore(query, x.c.label) ?? 0) }))
    .sort((a, b) => b.score - a.score);
  const groups = new Map<CommandGroup, Command[]>();
  for (const { c } of ranked) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  return [...groups.entries()].map(([group, items]) => ({ group, items }));
}

function CommandRow({
  c,
  id,
  active,
  onHover,
  onRun,
}: {
  c: Command;
  id: string;
  active: boolean;
  onHover: () => void;
  onRun: () => void;
}) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      className={active ? 'cmd-item cmd-item-on' : 'cmd-item'}
      onMouseMove={onHover}
      onClick={onRun}
    >
      {c.mark ? (
        <span className={`cmd-icon ${statusMark(c.mark)}`} />
      ) : (
        <Icon name={c.icon ?? 'arrowRight'} size={15} className="cmd-icon" />
      )}
      <span className="cmd-text">
        <span className="cmd-label" title={c.label}>
          {c.label}
        </span>
        {c.detail && (
          <span className="cmd-detail" title={c.detail}>
            {c.detail}
          </span>
        )}
      </span>
      {c.shortcut && <kbd className="kbd">{c.shortcut}</kbd>}
    </div>
  );
}

/** Arrow keys move the highlight and Enter runs it. Focus stays in the search box. */
function listKeys(count: number, at: number, setAt: (i: number) => void, run: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') setAt(count ? (at + 1) % count : 0);
    else if (e.key === 'ArrowUp') setAt(count ? (at - 1 + count) % count : 0);
    else if (e.key === 'Enter') run();
    // The search box is the only stop in the dialog: the list is driven by the arrow keys.
    else if (e.key !== 'Tab') return;
    e.preventDefault();
    e.stopPropagation();
  };
}

function useCommandSearch() {
  const store = useStore();
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const found = useMemo(() => search(buildCommands(store), query), [store, query]);
  const flat = found.flatMap((g) => g.items);
  useEffect(() => setAt(0), [query]);
  return { query, setQuery, at: Math.min(at, Math.max(flat.length - 1, 0)), setAt, found, flat };
}

type Search = ReturnType<typeof useCommandSearch>;

function run(c: Command | undefined) {
  if (!c) return;
  closeSheet();
  c.run();
}

function CommandList({ search: s, listId }: { search: Search; listId: string }) {
  const optionId = (i: number) => `${listId}-${i}`;
  useEffect(() => {
    document.getElementById(optionId(s.at))?.scrollIntoView({ block: 'nearest' });
  });
  return (
    <div id={listId} role="listbox" aria-label="Commands" className="cmd-list scroll">
      {s.found.map((g) => (
        <div key={g.group} role="group" aria-label={g.group}>
          <p className="eyebrow cmd-group" aria-hidden="true">
            {g.group}
          </p>
          {g.items.map((c) => {
            const i = s.flat.indexOf(c);
            return (
              <CommandRow
                key={c.id}
                c={c}
                id={optionId(i)}
                active={i === s.at}
                onHover={() => s.setAt(i)}
                onRun={() => run(c)}
              />
            );
          })}
        </div>
      ))}
      {s.flat.length === 0 && (
        <p className="cmd-empty">
          Nothing matches “{s.query}”. Try a shorter word, such as “map” or “copy”.
        </p>
      )}
    </div>
  );
}

function SearchBox({ search: s, listId }: { search: Search; listId: string }) {
  return (
    <label className="cmd-search">
      <Icon name="search" size={16} />
      <span className="visually-hidden">Search commands and recordings</span>
      <input
        autoFocus
        className="cmd-input"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={s.flat.length ? `${listId}-${s.at}` : undefined}
        placeholder="Type a command or a recording name"
        value={s.query}
        onChange={(e) => s.setQuery(e.target.value)}
        onKeyDown={listKeys(s.flat.length, s.at, s.setAt, () => run(s.flat[s.at]))}
      />
    </label>
  );
}

/** The command menu (⌘K): search every action and recording, then run one with Enter. */
export function CommandMenu() {
  useDialog(closeSheet);
  const s = useCommandSearch();
  const listId = useId();
  return (
    <div
      className="modal-backdrop cmd-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && closeSheet()}
    >
      <div className="cmd fade-in" role="dialog" aria-modal="true" aria-label="Command menu">
        <SearchBox search={s} listId={listId} />
        <CommandList search={s} listId={listId} />
        <p className="cmd-foot" aria-hidden="true">
          <span>
            <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> to move
          </span>
          <span>
            <kbd className="kbd">Enter</kbd> to run
          </span>
          <span>
            <kbd className="kbd">Esc</kbd> to close
          </span>
        </p>
      </div>
    </div>
  );
}
