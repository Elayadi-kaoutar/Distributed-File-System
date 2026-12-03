import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastType = 'success' | 'error' | 'info' | 'loading';

export interface ToastData {
  id: number;
  type: ToastType;
  title: string;
  description?: string;
  /** 0–1; renders a thin progress bar. */
  progress?: number;
}

interface ToastApi {
  show: (toast: Omit<ToastData, 'id'>) => number;
  update: (id: number, patch: Partial<Omit<ToastData, 'id'>>) => void;
  dismiss: (id: number) => void;
  success: (title: string, description?: string) => number;
  error: (title: string, description?: string) => number;
  info: (title: string, description?: string) => number;
}

const ToastContext = createContext<ToastApi | null>(null);

const LIFETIME: Record<ToastType, number | null> = { success: 3500, info: 4000, error: 7000, loading: null };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  const schedule = useCallback((id: number, type: ToastType) => {
    window.clearTimeout(timers.current.get(id));
    const ms = LIFETIME[type];
    if (ms) timers.current.set(id, window.setTimeout(() => dismiss(id), ms));
  }, [dismiss]);

  const show = useCallback<ToastApi['show']>((toast) => {
    const id = nextId.current++;
    setToasts((all) => [...all.slice(-3), { ...toast, id }]);
    schedule(id, toast.type);
    return id;
  }, [schedule]);

  const update = useCallback<ToastApi['update']>((id, patch) => {
    setToasts((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    if (patch.type) schedule(id, patch.type);
  }, [schedule]);

  const api = useMemo<ToastApi>(() => ({
    show, update, dismiss,
    success: (title, description) => show({ type: 'success', title, description }),
    error: (title, description) => show({ type: 'error', title, description }),
    info: (title, description) => show({ type: 'info', title, description }),
  }), [show, update, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toaster toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

const ICON: Record<ToastType, { icon: typeof Info; tone: string }> = {
  success: { icon: CheckCircle2, tone: 'text-ok' },
  error: { icon: AlertCircle, tone: 'text-bad' },
  info: { icon: Info, tone: 'text-accent-ink' },
  loading: { icon: Loader2, tone: 'text-accent-ink' },
};

function Toaster({ toasts, onDismiss }: { toasts: ToastData[]; onDismiss: (id: number) => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-16 z-[70] flex flex-col items-center gap-2 px-4 sm:bottom-5 sm:top-auto sm:flex-col-reverse"
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const { icon: Icon, tone } = ICON[t.type];
        return (
          <div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto w-full max-w-sm animate-slide-in overflow-hidden rounded-xl border border-line bg-surface shadow-pop sm:w-96"
          >
            <div className="flex items-start gap-3 p-3.5">
              <Icon className={cn('mt-0.5 h-[18px] w-[18px] shrink-0', tone, t.type === 'loading' && 'animate-spin')} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 line-clamp-3 text-[13px] leading-snug text-ink-3">{t.description}</p>}
              </div>
              <button
                onClick={() => onDismiss(t.id)}
                aria-label="Dismiss notification"
                className="focus-ring -m-1 rounded-md p-1 text-ink-3 transition-colors hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {t.progress != null && (
              <div className="h-0.5 bg-subtle">
                <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.round(t.progress * 100)}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
