import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconButton } from './Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Use for dialogs that render their own header (e.g. file preview). */
  bare?: boolean;
  /** Prevent closing via Esc/backdrop (e.g. while a request is in flight). */
  locked?: boolean;
}

const WIDTH = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-xl', xl: 'max-w-5xl' };

/** Accessible modal: portal, focus restore, Esc/backdrop close, body scroll lock. */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', bare, locked }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const el = panel.current;
    const autofocus = el?.querySelector<HTMLElement>('[data-autofocus]');
    (autofocus ?? el)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) { e.stopPropagation(); onCloseRef.current(); }
      if (e.key !== 'Tab' || !el) return;
      const focusable = el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),textarea,select,[tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, locked]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade bg-ink/40 backdrop-blur-[2px] dark:bg-black/60" onClick={() => !locked && onClose()} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92vh] w-full animate-pop flex-col overflow-hidden border border-line bg-surface shadow-pop outline-none',
          'rounded-t-2xl sm:rounded-2xl', WIDTH[size],
        )}
      >
        {!bare && (
          <div className="flex items-start gap-4 px-5 pb-1 pt-5">
            <div className="min-w-0 flex-1">
              {title && <h2 id={titleId} className="text-base font-semibold tracking-tight text-ink">{title}</h2>}
              {description && <p id={descId} className="mt-1 text-sm leading-relaxed text-ink-3">{description}</p>}
            </div>
            <IconButton label="Close" size="sm" onClick={onClose} disabled={locked} className="-mr-1.5 -mt-1">
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        )}
        {children && <div className={cn('min-h-0 flex-1 overflow-y-auto', !bare && 'px-5 py-4')}>{children}</div>}
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-line bg-canvas/60 px-5 py-3.5 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
