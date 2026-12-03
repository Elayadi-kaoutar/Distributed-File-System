import { useState } from 'react';
import { AlertCircle, Check, ChevronDown, RotateCcw, X } from 'lucide-react';
import { useUpload, type UploadJob } from '@/context/UploadContext';
import { IconButton } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { FileIcon } from '@/components/files/FileIcon';
import { cn } from '@/lib/cn';
import { formatBytes, plural } from '@/lib/format';
import { basename } from '@/lib/path';

function Row({ job }: { job: UploadJob }) {
  const { cancel, retry } = useUpload();
  const ratio = job.size ? job.written / job.size : job.status === 'done' ? 1 : 0;
  const name = job.finalName ?? basename(job.label);
  const status =
    job.status === 'queued' ? 'Waiting…'
    : job.status === 'uploading' ? `${formatBytes(job.written)} of ${formatBytes(job.size)}`
    : job.status === 'done' ? formatBytes(job.size)
    : job.status === 'cancelled' ? 'Cancelled'
    : job.error;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <FileIcon name={name} isDirectory={false} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-ink" title={job.label}>{name}</p>
        {job.status === 'uploading' || job.status === 'queued'
          ? <ProgressBar value={job.status === 'queued' ? 0 : ratio} className="mt-1.5" />
          : <p className={cn('truncate text-xs', job.status === 'error' ? 'text-bad' : 'text-ink-3')}>{status}</p>}
        {(job.status === 'uploading' || job.status === 'queued') && <p className="mt-1 text-xs text-ink-3">{status}</p>}
      </div>
      {job.status === 'done' && <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Done" />}
      {job.status === 'error' && (
        <>
          <AlertCircle className="h-4 w-4 shrink-0 text-bad" aria-label="Failed" />
          <IconButton label="Retry upload" size="sm" onClick={() => retry(job.id)}><RotateCcw className="h-3.5 w-3.5" /></IconButton>
        </>
      )}
      {(job.status === 'queued' || job.status === 'uploading') && (
        <IconButton label={`Cancel upload of ${name}`} size="sm" onClick={() => cancel(job.id)}><X className="h-3.5 w-3.5" /></IconButton>
      )}
    </li>
  );
}

/** Floating queue with real per-file progress (bytes written to the storage server). */
export function UploadPanel() {
  const { jobs, clearFinished } = useUpload();
  const [collapsed, setCollapsed] = useState(false);
  if (!jobs.length) return null;

  const active = jobs.filter((j) => j.status === 'queued' || j.status === 'uploading').length;
  const failed = jobs.filter((j) => j.status === 'error').length;
  const title = active ? `Uploading ${plural(active, 'item')}` : failed ? `${plural(failed, 'upload')} failed` : 'Uploads complete';

  return (
    <section aria-label="Uploads" className="fixed bottom-4 right-4 z-40 w-[360px] max-w-[calc(100vw-2rem)] animate-slide-up overflow-hidden rounded-xl border border-line bg-surface shadow-pop max-sm:inset-x-4 max-sm:w-auto">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <h2 className="flex-1 text-sm font-semibold text-ink">{title}</h2>
        <IconButton label={collapsed ? 'Expand uploads' : 'Collapse uploads'} size="sm" onClick={() => setCollapsed((c) => !c)}>
          <ChevronDown className={cn('h-4 w-4 transition-transform', collapsed && 'rotate-180')} />
        </IconButton>
        {!active && <IconButton label="Dismiss" size="sm" onClick={clearFinished}><X className="h-4 w-4" /></IconButton>}
      </header>
      {!collapsed && <ul className="max-h-72 divide-y divide-line overflow-y-auto">{jobs.map((j) => <Row key={j.id} job={j} />)}</ul>}
    </section>
  );
}
