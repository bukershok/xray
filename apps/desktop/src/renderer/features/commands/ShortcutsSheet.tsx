import { Icon } from '../../components/Icon';
import { shortcut } from '../../format';
import { closeSheet } from './sheet-store';
import { useDialog } from './useDialog';
import './commands.css';

interface Line {
  keys: string[];
  what: string;
  /** A word between the keys, for a range such as "⌘1 to ⌘9". */
  between?: string;
}

/** Every shortcut in the app, by where it works. The app menu holds ⌘N, ⌘O, ⌘E and ⌘. too. */
function shortcutGroups(): Array<{ title: string; lines: Line[] }> {
  return [
    {
      title: 'Anywhere',
      lines: [
        { keys: [shortcut('K')], what: 'Command menu: search actions, tabs and recordings' },
        { keys: [shortcut('N')], what: 'New recording' },
        { keys: [shortcut('O')], what: 'Open a shared recording' },
        { keys: ['?'], what: 'This list (when you are not typing)' },
        { keys: ['Esc'], what: 'Close a dialog or menu' },
      ],
    },
    {
      title: 'While recording',
      lines: [{ keys: [shortcut('.')], what: 'Stop and review' }],
    },
    {
      title: 'In a recording',
      lines: [
        {
          keys: [shortcut('1'), shortcut('9')],
          between: 'to',
          what: 'Open a tab, from Story (1) to Ask (9)',
        },
        { keys: [shortcut('E')], what: 'Share a masked copy' },
        { keys: ['↑', '↓'], what: 'Move between steps in the story' },
      ],
    },
    {
      title: 'Flow map',
      lines: [
        { keys: ['Space'], what: 'Play or pause' },
        { keys: ['←', '→'], what: 'One step back or forward' },
      ],
    },
  ];
}

function Keys({ keys, between }: Pick<Line, 'keys' | 'between'>) {
  return (
    <span className="keys-combo">
      {keys.map((k, i) => (
        <span key={k} className="keys-key">
          {i > 0 && between && <span className="keys-between">{between}</span>}
          <kbd className="kbd">{k}</kbd>
        </span>
      ))}
    </span>
  );
}

function ShortcutList() {
  return (
    <div className="modal-body keys-body scroll">
      {shortcutGroups().map((g) => (
        <section key={g.title} className="keys-group" aria-label={g.title}>
          <h3 className="eyebrow">{g.title}</h3>
          <dl className="keys-list">
            {g.lines.map((l) => (
              <div key={l.what} className="keys-line">
                <dt>
                  <Keys keys={l.keys} between={l.between} />
                </dt>
                <dd>{l.what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/** The list of keyboard shortcuts, opened with "?". */
export function ShortcutsSheet() {
  useDialog(closeSheet);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && closeSheet()}
    >
      <div
        className="modal keys fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="keys-title"
      >
        <div className="modal-head">
          <h2 id="keys-title" className="keys-title">
            Keyboard shortcuts
          </h2>
          <button
            className="btn btn-ghost btn-icon"
            onClick={closeSheet}
            aria-label="Close"
            autoFocus
          >
            <Icon name="close" />
          </button>
        </div>
        <ShortcutList />
      </div>
    </div>
  );
}
