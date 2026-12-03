import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { probeNaming, probeStorage, scanCluster, type ClusterScan } from '@/api/fileSystem';
import { fetchProxyConfig, type ProxyConfig } from '@/api/naming';
import { useKnownNodes, type KnownNode } from '@/api/nodes';
import { isAbort } from '@/lib/async';
import type { Status } from '@/components/ui/StatusDot';

export interface NodeStatus extends KnownNode {
  status: Status;
  latency?: number;
}

interface ClusterValue {
  naming: { status: Status; latency?: number; checkedAt?: number };
  config: ProxyConfig | null;
  nodes: NodeStatus[];
  /** Probe the naming server and every known storage node now. */
  refresh: () => Promise<void>;
  scan: { result: ClusterScan | null; running: boolean; progress: number; error: string | null };
  runScan: () => Promise<void>;
}

const ClusterContext = createContext<ClusterValue | null>(null);
const POLL_MS = 10_000;

export function ClusterProvider({ children }: { children: ReactNode }) {
  const known = useKnownNodes();
  const [naming, setNaming] = useState<ClusterValue['naming']>({ status: 'checking' });
  const [health, setHealth] = useState<Record<string, { status: Status; latency?: number }>>({});
  const [config, setConfig] = useState<ProxyConfig | null>(null);
  const [scan, setScan] = useState<ClusterValue['scan']>({ result: null, running: false, progress: 0, error: null });
  const knownRef = useRef(known);
  knownRef.current = known;
  const scanAbort = useRef<AbortController | null>(null);

  useEffect(() => { fetchProxyConfig().then(setConfig).catch(() => undefined); }, []);

  const refresh = useCallback(async () => {
    const n = await probeNaming();
    setNaming({ status: n.online ? 'online' : 'offline', latency: n.latency, checkedAt: Date.now() });
    const results = await Promise.all(knownRef.current.map(async (node) => {
      const p = await probeStorage(node.endpoint, node.samplePath);
      return [node.key, { status: (p.online ? 'online' : 'offline') as Status, latency: p.latency }] as const;
    }));
    setHealth(Object.fromEntries(results));
  }, []);

  // Poll while the tab is visible; probe immediately when a new node is discovered.
  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [refresh]);
  const knownKeys = known.map((k) => k.key).join('|');
  useEffect(() => { if (known.length) void refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [knownKeys]);

  const runScan = useCallback(async () => {
    scanAbort.current?.abort();
    const controller = new AbortController();
    scanAbort.current = controller;
    setScan((s) => ({ ...s, running: true, progress: 0, error: null }));
    try {
      const result = await scanCluster(controller.signal, (done, total) => setScan((s) => ({ ...s, progress: total ? done / total : 1 })));
      setScan({ result, running: false, progress: 1, error: null });
      setHealth((h) => ({ ...h, ...Object.fromEntries(result.nodes.map((n) => [n.key, { status: (n.online ? 'online' : 'offline') as Status, latency: n.latency }])) }));
    } catch (e) {
      if (isAbort(e)) return;
      setScan((s) => ({ ...s, running: false, error: e instanceof Error ? e.message : 'Scan failed' }));
    }
  }, []);

  const nodes = useMemo<NodeStatus[]>(
    () => known.map((k) => ({ ...k, status: health[k.key]?.status ?? 'checking', latency: health[k.key]?.latency })),
    [known, health],
  );

  const value = useMemo(() => ({ naming, config, nodes, refresh, scan, runScan }), [naming, config, nodes, refresh, scan, runScan]);
  return <ClusterContext.Provider value={value}>{children}</ClusterContext.Provider>;
}

export function useCluster(): ClusterValue {
  const ctx = useContext(ClusterContext);
  if (!ctx) throw new Error('useCluster must be used inside <ClusterProvider>');
  return ctx;
}
