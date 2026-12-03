import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Square } from 'lucide-react';
import { fetchFileMeta, walkTree, type FsEntry } from '@/api/fileSystem';
import { describeError } from '@/api/http';
import { useCluster } from '@/context/ClusterContext';
import { useEntryActions } from '@/hooks/useEntryActions';
import { FileList } from '@/components/files/FileViews';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { NoResultsArt } from '@/components/ui/Illustrations';
import type { Status } from '@/components/ui/StatusDot';
import { isAbort, mapLimit } from '@/lib/async';
import { plural } from '@/lib/format';
import type { MetaMap } from '@/hooks/useDirectory';
import { useRevision } from '@/lib/revision';

/** Recursive search: walks every folder through the real naming-server API. */
export function SearchPage({ query }: { query: string }) {
  const { nodes } = useCluster();
  const revision = useRevision();
  const [results, setResults] = useState<FsEntry[]>([]);
  const [meta, setMeta] = useState<MetaMap>({});
  const [scanned, setScanned] = useState(0);
  const [running, setRunning] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const controller = useRef<AbortController | null>(null);
  const { actions, dialogs } = useEntryActions((paths) => setResults((r) => r.filter((e) => !paths.includes(e.path))));

  useEffect(() => {
    const c = new AbortController();
    controller.current = c;
    const needle = query.trim().toLowerCase();
    setResults([]); setMeta({}); setScanned(0); setRunning(true); setError(null);
    (async () => {
      try {
        await walkTree({
          signal: c.signal,
          onProgress: setScanned,
          onEntries: (entries) => {
            const hits = entries.filter((e) => e.name.toLowerCase().includes(needle));
            if (!hits.length) return;
            setResults((r) => [...r, ...hits]);
            void mapLimit(hits.filter((h) => !h.isDirectory), 4, async (h) => {
              let v: MetaMap[string];
              try { v = await fetchFileMeta(h.path, c.signal); } catch (e) { if (isAbort(e)) throw e; v = 'unavailable'; }
              setMeta((m) => ({ ...m, [h.path]: v }));
            }, c.signal).catch(() => undefined);
          },
        });
      } catch (e) {
        if (!isAbort(e)) setError(describeError(e));
      } finally {
        if (!c.signal.aborted) setRunning(false);
      }
    })();
    return () => c.abort();
  }, [query, revision]);

  const statusOf = (s: string): Status => nodes.find((n) => n.key === s)?.status ?? 'checking';
  const sorted = [...results].sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name, undefined, { numeric: true }));

  return (
    <div>
      <a href="#/files/" className="focus-ring -ml-1.5 mb-3 inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[13px] text-ink-3 hover:bg-subtle hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> All files</a>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-[22px]">Results for “{query}”</h1>
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-3" aria-live="polite">
            {running && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {plural(results.length, 'result')} · {running ? `searching, ${plural(scanned, 'folder')} scanned` : `${plural(scanned, 'folder')} searched`}
          </p>
        </div>
        {running && <Button size="sm" icon={<Square className="h-3.5 w-3.5" />} onClick={() => { controller.current?.abort(); setRunning(false); }}>Stop</Button>}
      </div>

      <div className="mt-6">
        {error ? <EmptyState illustration={<NoResultsArt />} title="Search was interrupted" description={error} />
          : sorted.length > 0 ? <FileList entries={sorted} meta={meta} selected={selected} onToggle={(p) => setSelected((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; })} actions={actions} statusOf={statusOf} showLocation />
          : !running ? <EmptyState illustration={<NoResultsArt />} title={`Nothing named “${query}”`} description="No file or folder in the whole file system has that name. Check the spelling or try a shorter term." />
          : <div className="skeleton h-40 rounded-xl" aria-busy />}
      </div>
      {dialogs}
    </div>
  );
}
