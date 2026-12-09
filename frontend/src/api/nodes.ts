import { useSyncExternalStore } from 'react';
import type { StorageEndpoint } from './naming';
import { endpointKey } from './storage';

/**
 * Registry of storage servers the UI has actually seen. The naming server has no
 * "list servers" endpoint, so nodes are discovered from /getstorage answers while
 * the user browses, reads, uploads or runs a cluster scan.
 */
export interface KnownNode {
  key: string;
  endpoint: StorageEndpoint;
  /** A file known to live there; used as the target of liveness probes. */
  samplePath: string;
}

const nodes = new Map<string, KnownNode>();
const listeners = new Set<() => void>();
let snapshot: KnownNode[] = [];

export function recordNode(endpoint: StorageEndpoint, samplePath: string) {
  const key = endpointKey(endpoint);
  if (nodes.has(key)) return;
  nodes.set(key, { key, endpoint, samplePath });
  snapshot = [...nodes.values()].sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  listeners.forEach((l) => l());
}

/** Forgets every node (another user signed in: their cluster view starts empty). */
export function clearNodes() {
  nodes.clear();
  snapshot = [];
  listeners.forEach((l) => l());
}

export function useKnownNodes(): KnownNode[] {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => snapshot,
  );
}
