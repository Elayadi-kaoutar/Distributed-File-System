import { Database, Server } from 'lucide-react';
import type { NodeStatus } from '@/context/ClusterContext';
import { StatusDot, type Status } from '@/components/ui/StatusDot';
import { cn } from '@/lib/cn';

const ROW = 56;
const GAP = 14;
const W = 120;

/** Naming server on the left, every discovered storage node on the right; link colour = live status. */
export function ClusterTopology({ naming, nodes, namingAddress }: { naming: Status; nodes: NodeStatus[]; namingAddress?: string }) {
  const count = Math.max(nodes.length, 1);
  const height = count * ROW + (count - 1) * GAP;
  const mid = height / 2;
  const y = (i: number) => i * (ROW + GAP) + ROW / 2;

  return (
    <div className="flex items-center overflow-x-auto" role="img" aria-label={`Naming server ${naming}, ${nodes.length} storage nodes`}>
      <div className="flex w-52 shrink-0 items-center gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-card">
        <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-accent-soft text-accent-ink"><Server className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium text-ink"><StatusDot status={naming} className="ring-0" /> Naming server</p>
          <p className="truncate font-mono text-xs text-ink-3">{namingAddress ?? '—'}</p>
        </div>
      </div>

      <svg width={W} height={height} className="shrink-0" fill="none" aria-hidden>
        {nodes.map((n, i) => (
          <path
            key={n.key}
            d={`M0 ${mid} C ${W * 0.55} ${mid}, ${W * 0.45} ${y(i)}, ${W} ${y(i)}`}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={n.status === 'offline' || naming === 'offline' ? '4 5' : undefined}
            className={n.status === 'online' && naming !== 'offline' ? 'stroke-ok/70' : n.status === 'offline' ? 'stroke-bad/60' : 'stroke-line-strong'}
          />
        ))}
        {nodes.length === 0 && <path d={`M0 ${mid} H${W}`} strokeWidth="2" strokeDasharray="4 5" className="stroke-line-strong" />}
      </svg>

      <ul className="flex shrink-0 flex-col" style={{ gap: GAP }}>
        {nodes.length === 0 && (
          <li className="flex w-52 items-center rounded-xl border border-dashed border-line-strong px-4 text-[13px] text-ink-3" style={{ height: ROW }}>No nodes discovered</li>
        )}
        {nodes.map((n) => (
          <li key={n.key} className={cn('flex w-56 items-center gap-3 rounded-xl border bg-surface px-3.5 shadow-card', n.status === 'offline' ? 'border-bad/40' : 'border-line')} style={{ height: ROW }}>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-subtle text-ink-2"><Database className="h-[18px] w-[18px]" aria-hidden /></span>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-medium text-ink"><StatusDot status={n.status} className="ring-0" /> Storage node</p>
              <p className="truncate font-mono text-xs text-ink-3">{n.key}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
