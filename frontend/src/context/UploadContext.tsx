import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ensureDirectory, listDirectory, uploadFile, type ConflictPolicy } from '@/api/fileSystem';
import { describeError } from '@/api/http';
import { isAbort } from '@/lib/async';
import { join, segments } from '@/lib/path';
import type { UploadItem } from '@/lib/dropItems';
import { ConflictDialog } from '@/components/dialogs/ConflictDialog';
import { useToast } from './ToastContext';

export type UploadStatus = 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';

export interface UploadJob {
  id: number;
  /** Original name (or relative path for folder uploads). */
  label: string;
  /** Final file name once uploaded (may differ when "keep both" renamed it). */
  finalName?: string;
  dir: string;
  size: number;
  written: number;
  status: UploadStatus;
  error?: string;
}

interface UploadValue {
  jobs: UploadJob[];
  enqueue: (items: UploadItem[], dir: string) => Promise<void>;
  cancel: (id: number) => void;
  retry: (id: number) => void;
  clearFinished: () => void;
}

const UploadContext = createContext<UploadValue | null>(null);
const CONCURRENCY = 2;

interface Runtime { file: File; relativePath: string; dir: string; conflict: ConflictPolicy; cancelled?: boolean; controller?: AbortController }

export function UploadProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const runtime = useRef(new Map<number, Runtime>());
  const nextId = useRef(1);
  const active = useRef(0);
  const batch = useRef({ done: 0, failed: 0, total: 0 });
  const [conflict, setConflict] = useState<{ names: string[]; resolve: (p: ConflictPolicy | null) => void } | null>(null);

  const patch = useCallback((id: number, change: Partial<UploadJob>) => {
    setJobs((all) => all.map((j) => (j.id === id ? { ...j, ...change } : j)));
  }, []);

  const finishBatchIfIdle = useCallback(() => {
    if (active.current > 0) return;
    const b = batch.current;
    if (b.total === 0) return;
    if (b.done > 0) toast.success(b.done === 1 ? 'Upload complete' : `${b.done} uploads complete`, b.failed ? `${b.failed} failed.` : undefined);
    else if (b.failed > 0) toast.error('Upload failed', 'Open the upload panel for details.');
    batch.current = { done: 0, failed: 0, total: 0 };
  }, [toast]);

  /** Ids waiting for a free slot. Lives in a ref: scheduling must never run inside a state updater. */
  const waiting = useRef<number[]>([]);

  const run = useCallback(async (id: number, rt: Runtime) => {
    const controller = new AbortController();
    rt.controller = controller;
    patch(id, { status: 'uploading', written: 0, error: undefined });
    try {
      const parts = segments(rt.relativePath);
      const name = parts.pop() as string;
      const targetDir = parts.length ? join(rt.dir, parts.join('/')) : rt.dir;
      if (parts.length) await ensureDirectory(targetDir);
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const finalName = await uploadFile(rt.file, targetDir, name, {
        conflict: rt.conflict,
        signal: controller.signal,
        onProgress: (written) => patch(id, { written }),
      });
      patch(id, { status: 'done', written: rt.file.size, finalName });
      batch.current.done++;
    } catch (e) {
      if (isAbort(e) || controller.signal.aborted) patch(id, { status: 'cancelled' });
      else { patch(id, { status: 'error', error: describeError(e) }); batch.current.failed++; }
    }
  }, [patch]);

  const pump = useCallback(function pump() {
    while (active.current < CONCURRENCY && waiting.current.length) {
      const id = waiting.current.shift() as number;
      const rt = runtime.current.get(id);
      if (!rt || rt.cancelled) continue;
      active.current++;
      void run(id, rt).finally(() => {
        active.current--;
        pump();
        finishBatchIfIdle();
      });
    }
  }, [run, finishBatchIfIdle]);

  const enqueue = useCallback(async (items: UploadItem[], dir: string) => {
    if (!items.length) return;

    // Only single files at the top level can collide visibly; folders merge.
    let policy: ConflictPolicy = 'keep-both';
    try {
      const existing = new Set((await listDirectory(dir)).map((e) => e.name));
      const clashes = items.filter((i) => segments(i.relativePath).length === 1 && existing.has(i.relativePath)).map((i) => i.relativePath);
      if (clashes.length) {
        const answer = await new Promise<ConflictPolicy | null>((resolve) => setConflict({ names: clashes, resolve }));
        setConflict(null);
        if (!answer) return;
        policy = answer;
      }
    } catch { /* if the check fails, uploadFile still resolves clashes per file */ }

    const created: UploadJob[] = items.map((item) => {
      const id = nextId.current++;
      runtime.current.set(id, { file: item.file, relativePath: item.relativePath, dir, conflict: policy });
      waiting.current.push(id);
      return { id, label: item.relativePath, dir, size: item.file.size, written: 0, status: 'queued' };
    });
    batch.current.total += created.length;
    setJobs((all) => [...all, ...created]);
    pump();
  }, [pump]);

  const cancel = useCallback((id: number) => {
    const rt = runtime.current.get(id);
    if (rt) { rt.cancelled = true; rt.controller?.abort(); }
    setJobs((all) => all.map((j) => (j.id === id && (j.status === 'queued' || j.status === 'uploading') ? { ...j, status: 'cancelled' } : j)));
  }, []);

  const retry = useCallback((id: number) => {
    const rt = runtime.current.get(id);
    if (!rt) return;
    rt.conflict = 'keep-both';
    rt.cancelled = false;
    batch.current.total++;
    waiting.current.push(id);
    patch(id, { status: 'queued', error: undefined, written: 0 });
    pump();
  }, [patch, pump]);

  const clearFinished = useCallback(() => {
    setJobs((all) => all.filter((j) => j.status === 'queued' || j.status === 'uploading'));
  }, []);

  // Warn before leaving the page mid-upload.
  const busy = jobs.some((j) => j.status === 'queued' || j.status === 'uploading');
  useEffect(() => {
    if (!busy) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [busy]);

  const value = useMemo(() => ({ jobs, enqueue, cancel, retry, clearFinished }), [jobs, enqueue, cancel, retry, clearFinished]);
  return (
    <UploadContext.Provider value={value}>
      {children}
      <ConflictDialog request={conflict} onResolve={(p) => conflict?.resolve(p)} />
    </UploadContext.Provider>
  );
}

export function useUpload(): UploadValue {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error('useUpload must be used inside <UploadProvider>');
  return ctx;
}
