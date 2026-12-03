import { cn } from '@/lib/cn';

/** Determinate when `value` (0–1) is given, otherwise an indeterminate sweep. */
export function ProgressBar({ value, tone = 'accent', className }: { value?: number; tone?: 'accent' | 'ok' | 'bad'; className?: string }) {
  const color = tone === 'ok' ? 'bg-ok' : tone === 'bad' ? 'bg-bad' : 'bg-accent';
  return (
    <div
      className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-subtle', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value == null ? undefined : Math.round(value * 100)}
    >
      {value == null
        ? <div className={cn('absolute inset-y-0 w-2/5 rounded-full animate-indeterminate', color)} />
        : <div className={cn('h-full rounded-full transition-[width] duration-200', color)} style={{ width: `${Math.max(2, Math.round(value * 100))}%` }} />}
    </div>
  );
}
