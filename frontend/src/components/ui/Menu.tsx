import {
  cloneElement, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState,
  type ReactElement, type ReactNode, type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

interface TriggerProps {
  ref: Ref<HTMLElement>;
  onClick: (e: React.MouseEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
}

const CloseContext = createContext<() => void>(() => undefined);

interface MenuProps {
  /** The element that opens the menu; it receives ref/onClick/aria props. */
  trigger: ReactElement;
  children: ReactNode;
  align?: 'start' | 'end';
  width?: number;
}

/**
 * Dropdown menu rendered in a portal (so it is never clipped by overflow containers),
 * positioned against the trigger with viewport flipping, closable with Esc / outside click,
 * and navigable with the arrow keys.
 */
export function Menu({ trigger, children, align = 'end', width = 224 }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const place = () => {
      const r = triggerRef.current!.getBoundingClientRect();
      const h = panelRef.current?.offsetHeight ?? 200;
      const margin = 8;
      let left = align === 'end' ? r.right - width : r.left;
      left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - margin && r.top - h - 6 > margin) top = r.top - h - 6;
      setPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', close, true); };
  }, [open, align, width, close]);

  useEffect(() => {
    if (!open) { setPos(null); return; }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !triggerRef.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); triggerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus());
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);

  const onPanelKey = (e: React.KeyboardEvent) => {
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Tab') close();
  };

  const props: TriggerProps = {
    ref: (el) => { triggerRef.current = el; },
    onClick: (e) => { e.stopPropagation(); e.preventDefault(); setOpen((o) => !o); },
    onKeyDown: (e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); } },
    'aria-haspopup': 'menu',
    'aria-expanded': open,
  };

  return (
    <>
      {cloneElement(trigger, props as never)}
      {open && createPortal(
        <CloseContext.Provider value={close}>
          <div
            ref={panelRef}
            role="menu"
            onKeyDown={onPanelKey}
            onClick={(e) => e.stopPropagation()}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width }}
            className={cn('fixed z-[60] animate-pop rounded-xl border border-line bg-surface p-1.5 shadow-pop', !pos && 'invisible')}
          >
            {children}
          </div>
        </CloseContext.Provider>,
        document.body,
      )}
    </>
  );
}

interface MenuItemProps {
  icon?: ReactNode;
  children: ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  selected?: boolean;
  hint?: string;
}

export function MenuItem({ icon, children, onSelect, danger, disabled, selected, hint }: MenuItemProps) {
  const close = useContext(CloseContext);
  return (
    <button
      role="menuitem"
      disabled={disabled}
      onClick={() => { close(); onSelect?.(); }}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] outline-none transition-colors',
        'focus-visible:bg-subtle disabled:opacity-40',
        danger ? 'text-bad hover:bg-bad-soft focus-visible:bg-bad-soft' : 'text-ink-2 hover:bg-subtle hover:text-ink focus-visible:text-ink',
        selected && 'font-medium text-ink',
      )}
    >
      {icon && <span className={cn('flex h-4 w-4 items-center justify-center', danger ? 'text-bad' : 'text-ink-3')}>{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-xs text-ink-3">{hint}</span>}
      {selected && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
    </button>
  );
}

export const MenuSeparator = () => <div role="separator" className="my-1.5 h-px bg-line" />;

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-ink-3">{children}</p>
);
