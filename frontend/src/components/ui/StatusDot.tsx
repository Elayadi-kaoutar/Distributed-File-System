import { cn } from '@/lib/cn';

export type Status = 'online' | 'offline' | 'checking';

const TONE: Record<Status, string> = {
  online: 'bg-ok',
  offline: 'bg-bad',
  checking: 'bg-ink-3/50 animate-pulse',
};
export const STATUS_LABEL: Record<Status, string> = { online: 'Online', offline: 'Unreachable', checking: 'Checking' };

/** Small status indicator; the ring on "online" is static (no decorative motion). */
export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      role="img"
      aria-label={STATUS_LABEL[status]}
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', TONE[status], status === 'online' && 'ring-[3px] ring-ok/20', status === 'offline' && 'ring-[3px] ring-bad/20', className)}
    />
  );
}
