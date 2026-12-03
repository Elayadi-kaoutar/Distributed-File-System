import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchFileMeta, listDirectory, type FileMeta, type FsEntry } from '@/api/fileSystem';
import { isAbort, mapLimit } from '@/lib/async';
import { useRevision } from '@/lib/revision';
import type { DfsError } from '@/api/http';

export type MetaMap = Record<string, FileMeta | 'unavailable'>;

interface State {
  path: string;
  entries: FsEntry[] | null;
  meta: MetaMap;
  error: DfsError | Error | null;
  loading: boolean;
}

/**
 * Loads a directory, then fills in size / hosting server of its files progressively.
 * Re-fetches when the path changes, when any mutation bumps the revision, or on `reload()`.
 * Stale entries stay visible during a background refresh to avoid flicker.
 */
export function useDirectory(path: string, options: { withMeta?: boolean } = {}) {
  const { withMeta = true } = options;
  const revision = useRevision();
  const [token, setToken] = useState(0);
  const [state, setState] = useState<State>({ path, entries: null, meta: {}, error: null, loading: true });
  const metaRef = useRef<MetaMap>({});

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState((s) => (s.path === path ? { ...s, loading: true } : { path, entries: null, meta: {}, error: null, loading: true }));
    if (state.path !== path) metaRef.current = {};

    (async () => {
      try {
        const entries = await listDirectory(path, signal);
        setState({ path, entries, meta: metaRef.current, error: null, loading: false });
        if (!withMeta) return;
        const files = entries.filter((e) => !e.isDirectory);
        await mapLimit(files, 4, async (file) => {
          let value: FileMeta | 'unavailable';
          try { value = await fetchFileMeta(file.path, signal); }
          catch (e) { if (isAbort(e)) throw e; value = 'unavailable'; }
          metaRef.current = { ...metaRef.current, [file.path]: value };
          setState((s) => (s.path === path ? { ...s, meta: metaRef.current } : s));
        }, signal);
      } catch (e) {
        if (isAbort(e)) return;
        setState((s) => ({ ...s, path, error: e as Error, loading: false }));
      }
    })();

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, revision, token, withMeta]);

  const reload = useCallback(() => setToken((t) => t + 1), []);
  return { entries: state.entries, meta: state.meta, error: state.error, loading: state.loading, reload };
}
