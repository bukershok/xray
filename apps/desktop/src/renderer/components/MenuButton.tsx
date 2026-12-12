import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Icon, type IconName } from './Icon';

export interface MenuItem {
  id: string;
  label: string;
  icon: IconName;
  onSelect: () => void;
  disabled?: boolean;
  /** Why the item does what it does, or why it is off. Shown as a tooltip. */
  hint?: string;
  danger?: boolean;
  /** Keeps the menu open after the item is chosen, for a second "are you sure" click. */
  keepOpen?: boolean;
}

function itemsOf(menu: HTMLElement | null): HTMLButtonElement[] {
  return [...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
}

/** Arrow keys move between items, Home and End jump, Esc and Tab close. */
function menuKeyHandler(menu: RefObject<HTMLDivElement | null>, close: (focus: boolean) => void) {
  return (e: KeyboardEvent) => {
    const items = itemsOf(menu.current);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => items[(i + items.length) % items.length]?.focus();
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Escape') close(true);
    else if (e.key === 'Tab') return close(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
}

/** Closes the menu on a click anywhere else. */
function useOutsideClick(open: boolean, root: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, root, close]);
}

function MenuList({ items, onChoose }: { items: MenuItem[]; onChoose: (item: MenuItem) => void }) {
  return (
    <>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          tabIndex={-1}
          className={item.danger ? 'menu-item menu-item-danger' : 'menu-item'}
          disabled={item.disabled}
          title={item.hint}
          onClick={() => onChoose(item)}
        >
          <Icon name={item.icon} size={14} />
          {item.label}
        </button>
      ))}
    </>
  );
}

function useMenu(onClose?: () => void) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = (focus: boolean) => {
    setOpen(false);
    onClose?.();
    if (focus) button.current?.focus();
  };
  useOutsideClick(open, root, () => close(false));
  useEffect(() => {
    if (open) itemsOf(menu.current)[0]?.focus();
  }, [open]);
  const choose = (item: MenuItem) => {
    if (!item.keepOpen) close(true);
    item.onSelect();
  };
  return { open, setOpen, root, button, menu, close, choose };
}

/** A button that opens a short menu of actions (role="menu"), such as "More". */
export function MenuButton({
  label,
  items,
  onClose,
  children,
}: {
  label: string;
  items: MenuItem[];
  onClose?: () => void;
  children: ReactNode;
}) {
  const m = useMenu(onClose);
  const menuId = useId();
  return (
    <div className="menu-root" ref={m.root}>
      <button
        ref={m.button}
        type="button"
        className="btn btn-sm btn-icon"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={m.open}
        aria-controls={m.open ? menuId : undefined}
        onClick={() => (m.open ? m.close(false) : m.setOpen(true))}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return;
          e.preventDefault();
          m.setOpen(true);
        }}
      >
        {children}
      </button>
      {m.open && (
        <div
          id={menuId}
          ref={m.menu}
          role="menu"
          aria-label={label}
          className="menu fade-in"
          onKeyDown={menuKeyHandler(m.menu, m.close)}
        >
          <MenuList items={items} onChoose={m.choose} />
        </div>
      )}
    </div>
  );
}
