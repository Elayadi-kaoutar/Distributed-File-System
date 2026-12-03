import { useEffect } from 'react';
import { AlertTriangle, Database, Info, RefreshCw } from 'lucide-react';
import { useCluster } from '@/context/ClusterContext';
import { ClusterTopology } from '@/components/servers/ClusterTopology';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusDot, STATUS_LABEL, type Status } from '@/components/ui/StatusDot';
import { formatBytes, formatLatency, formatTime, plural } from '@/lib/format';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-[13px] text-ink-3">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-ink">{value}</p>
    </div>
  );
}

export function ServersPage() {
  const { naming, config, nodes, scan, runScan, refresh } = useCluster();
  useEffect(() => { void runScan(); /* scan on open */ }, [runScan]);

  const result = scan.result;
  const online = nodes.filter((n) => n.status === 'online').length;
  const address = config ? `${config.namingHost}:${config.namingPort}` : undefined;
  const totalBytes = Math.max(1, result?.bytes ?? 0);
  const statusFor = (key: string): Status => nodes.find((n) => n.key === key)?.status ?? 'checking';
  const latencyFor = (key: string) => nodes.find((n) => n.key === key)?.latency;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-[22px]">Storage servers</h1>
          <p className="mt-1.5 text-[13px] text-ink-3" aria-live="polite">
            {scan.running ? `Scanning the file system… ${Math.round(scan.progress * 100)}%` : result ? `Last scanned at ${formatTime(result.scannedAt)}` : 'Not scanned yet'}
          </p>
        </div>
        <Button icon={<RefreshCw className={`h-4 w-4 ${scan.running ? 'animate-spin' : ''}`} />} onClick={() => { void refresh(); void runScan(); }} disabled={scan.running}>Rescan</Button>
      </div>

      {naming.status === 'offline' && (
        <div role="alert" className="mt-5 flex items-start gap-3 rounded-xl border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p><span className="font-medium">The naming server is unreachable.</span> Start it with <code className="rounded bg-surface/70 px-1 font-mono text-xs">naming.NamingServer 8080 8090</code>; this page updates automatically.</p>
        </div>
      )}

      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6" aria-label="Cluster topology">
        <ClusterTopology naming={naming.status} nodes={nodes} namingAddress={address} />
      </section>

      <section className="mt-4 grid grid-cols-2 divide-x divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:grid-cols-4 sm:divide-y-0" aria-label="Summary">
        <Stat label="Nodes online" value={`${online} / ${nodes.length}`} />
        <Stat label="Files" value={result ? result.files.toLocaleString() : '—'} />
        <Stat label="Folders" value={result ? result.folders.toLocaleString() : '—'} />
        <Stat label="Stored data" value={result ? formatBytes(result.bytes) : '—'} />
      </section>

      <h2 className="mb-3 mt-8 text-sm font-semibold text-ink">Nodes</h2>
      {scan.running && !result && <ProgressBar value={scan.progress || undefined} className="mb-4" />}
      {result && result.nodes.length === 0 && !scan.running && (
        <div className="rounded-xl border border-dashed border-line-strong px-6 py-10 text-center text-sm text-ink-3">
          No storage node hosts a file yet. Upload a file and rescan to see which server it lands on.
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(result?.nodes ?? []).map((n) => {
          const status = statusFor(n.key);
          return (
            <article key={n.key} className="rounded-xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-subtle text-ink-2"><Database className="h-5 w-5" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-mono text-sm font-medium text-ink">{n.key}</h3>
                  <p className="text-xs text-ink-3">Client port {n.endpoint.port}</p>
                </div>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${status === 'offline' ? 'bg-bad-soft text-bad' : status === 'online' ? 'bg-ok-soft text-ok' : 'bg-subtle text-ink-3'}`}>
                  <StatusDot status={status} className="ring-0" />{STATUS_LABEL[status]}
                </span>
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-ink-3">Files</dt><dd className="mt-0.5 font-medium tabular-nums text-ink">{n.files.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-ink-3">Stored</dt><dd className="mt-0.5 font-medium tabular-nums text-ink">{formatBytes(n.bytes)}</dd></div>
                <div><dt className="text-xs text-ink-3">Latency</dt><dd className="mt-0.5 font-medium tabular-nums text-ink">{status === 'online' ? formatLatency(latencyFor(n.key)) : '—'}</dd></div>
              </dl>
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs text-ink-3"><span>Share of stored data</span><span className="tabular-nums">{Math.round((n.bytes / totalBytes) * 100)}%</span></div>
                <ProgressBar value={n.bytes / totalBytes} tone={status === 'offline' ? 'bad' : 'accent'} />
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-6 flex max-w-2xl items-start gap-2 text-xs leading-relaxed text-ink-3">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>The naming server has no endpoint that lists storage servers, so nodes are discovered from where your {result ? plural(result.files, 'file') : 'files'} live. A server that hosts no file yet won’t appear. For replicated files, counts reflect the copy the naming server returned during the scan.</span>
      </p>
    </div>
  );
}
