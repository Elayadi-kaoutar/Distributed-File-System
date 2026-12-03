import { cn } from '@/lib/cn';

/** Brand mark: a stack of storage nodes. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white shadow-card', className)}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden>
        <rect x="3.5" y="4" width="17" height="4.4" rx="1.6" fill="currentColor" />
        <rect x="3.5" y="9.8" width="17" height="4.4" rx="1.6" fill="currentColor" opacity=".78" />
        <rect x="3.5" y="15.6" width="17" height="4.4" rx="1.6" fill="currentColor" opacity=".56" />
        <circle cx="7" cy="6.2" r=".9" fill="rgb(var(--accent))" />
        <circle cx="7" cy="12" r=".9" fill="rgb(var(--accent))" />
        <circle cx="7" cy="17.8" r=".9" fill="rgb(var(--accent))" />
      </svg>
    </span>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-ink">DFS Drive</span>
    </div>
  );
}
