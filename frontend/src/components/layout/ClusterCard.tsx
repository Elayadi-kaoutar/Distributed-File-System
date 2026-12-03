import { ChevronRight } from 'lucide-react';
import { useCluster } from '@/context/ClusterContext';
import { StatusDot } from '@/components/ui/StatusDot';
import { formatLatency, plural } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Compact live cluster summary pinned to the bottom of the sidebar. */
export function ClusterCard() {
  const { naming, nodes } = useCluster();
  const online = nodes.filter((n) => n.status === 'online').length;
  const down = nodes.filter((n) => n.status === 'offline').length;

  return (
    <a
      href="#/servers"
      className="focus-ring group block rounded-xl border border-line bg-surface p-3 shadow-card transition-colors hover:border-line-strong"
      aria-label="View storage servers"
    >
      <div className="flex items-center gap-2.5">
        <StatusDot status={naming.status} />
        <span className="flex-1 text-[13px] font-medium text-ink">Naming server</span>
        <span className="text-xs tabular-nums text-ink-3">{naming.status === 'online' ? formatLatency(naming.latency) : naming.status === 'offline' ? 'Offline' : '…'}</span>
      </div>
      <div className="mt-2.5 flex items-center gap-2.5 border-t border-line pt-2.5">
        <div className="flex gap-1" aria-hidden>
          {nodes.length === 0
            ? <span className="h-2 w-2 rounded-full bg-line-strong" />
            : nodes.slice(0, 6).map((n) => <StatusDot key={n.key} status={n.status} className="ring-0" />)}
        </div>
        <span className={cn('flex-1 text-xs', down ? 'text-bad' : 'text-ink-3')}>
          {nodes.length === 0 ? 'No storage nodes seen yet' : down ? `${plural(down, 'node')} unreachable` : `${plural(online, 'storage node')} online`}
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
    </a>
  );
}
