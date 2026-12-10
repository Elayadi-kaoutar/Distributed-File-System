/**
 * High-level file-system operations built from the naming/storage REST calls.
 * This is the only module the UI talks to; it owns locking, chunking and caching.
 */
import { DfsError, isUnreachable } from './http';
import { naming, type StorageEndpoint } from './naming';
import { storage, endpointKey } from './storage';
import { withLock } from './locking';
import { recordNode } from './nodes';
import { isAbort, mapLimit } from '@/lib/async';
import { basename, join, numberedName, parentOf, ROOT } from '@/lib/path';
import { bumpRevision } from '@/lib/revision';

export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
}

export interface FileMeta {
  size: number;
  /** "host:port" of the storage server that answered. */
  server: string;
}

const CHUNK = 1024 * 1024; // 1 MiB per storage_read / storage_write
const abortError = () => new DOMException('Aborted', 'AbortError');

/* ───────────────────────────── browsing ───────────────────────────── */

const inflight = new Map<string, Promise<FsEntry[]>>();

/**
 * Lists a directory under a shared lock. /list returns bare names, so each child
 * is classified with /is_directory (allowed because we hold the parent shared).
 * Concurrent callers for the same path share one request.
 */
export function listDirectory(path: string, signal?: AbortSignal): Promise<FsEntry[]> {
  let promise = inflight.get(path);
  if (!promise) {
    promise = withLock(path, false, async () => {
      const names = (await naming.list(path)).map(basename); // tolerate full paths too
      const entries = await mapLimit(names, 8, async (name): Promise<FsEntry | null> => {
        const child = join(path, name);
        try {
          return { name, path: child, isDirectory: await naming.isDirectory(child) };
        } catch (e) {
          if (e instanceof DfsError && e.kind === 'not-found') return null; // removed meanwhile
          throw e;
        }
      });
      return entries.filter((e): e is FsEntry => e !== null);
    }).finally(() => inflight.delete(path));
    inflight.set(path, promise);
  }
  return promise.then((entries) => {
    if (signal?.aborted) throw abortError();
    return entries;
  });
}

const metaCache = new Map<string, { meta: FileMeta; at: number }>();
const META_TTL = 30_000;
const invalidateMeta = () => metaCache.clear();

/** Drops everything cached per path. Paths are relative to the signed-in user, so it must run when the user changes. */
export function resetFileSystemCache() {
  metaCache.clear();
  inflight.clear();
}

/**
 * Storage tokens last about a minute. A long transfer renews its own: when the storage
 * server answers "unauthorized", ask the naming server for a fresh endpoint and retry once.
 */
async function renewing<T>(path: string, endpoint: { current: StorageEndpoint }, signal: AbortSignal | undefined, call: (e: StorageEndpoint) => Promise<T>): Promise<T> {
  try {
    return await call(endpoint.current);
  } catch (e) {
    if (!(e instanceof DfsError && e.kind === 'unauthorized')) throw e;
    endpoint.current = await naming.getStorage(path, { signal });
    return call(endpoint.current);
  }
}

/**
 * Size and hosting server of a file. This intentionally skips the shared file lock:
 * the naming server counts every shared lock as a "read" for its replication policy,
 * and browsing a folder must not inflate those counters. A rare race only yields a
 * missing value in the UI, never wrong data being written.
 */
export async function fetchFileMeta(path: string, signal?: AbortSignal): Promise<FileMeta> {
  const hit = metaCache.get(path);
  if (hit && Date.now() - hit.at < META_TTL) return hit.meta;
  const endpoint = await naming.getStorage(path, { signal });
  recordNode(endpoint, path);
  const size = await storage.size(endpoint, path, { signal });
  const meta = { size, server: endpointKey(endpoint) };
  metaCache.set(path, { meta, at: Date.now() });
  return meta;
}

/** Breadth-first walk of the whole tree, `concurrency` directories at a time. */
export async function walkTree(options: {
  root?: string;
  signal?: AbortSignal;
  concurrency?: number;
  onEntries?: (entries: FsEntry[], dir: string) => void;
  onProgress?: (directoriesScanned: number) => void;
}): Promise<void> {
  const { root = ROOT, signal, concurrency = 4, onEntries, onProgress } = options;
  const queue = [root];
  let active = 0;
  let scanned = 0;

  async function worker() {
    for (;;) {
      if (signal?.aborted) throw abortError();
      const dir = queue.shift();
      if (dir === undefined) {
        if (active === 0) return;
        await new Promise((r) => setTimeout(r, 15));
        continue;
      }
      active++;
      try {
        const entries = await listDirectory(dir, signal);
        for (const e of entries) if (e.isDirectory) queue.push(e.path);
        onEntries?.(entries, dir);
      } catch (e) {
        if (isAbort(e) || isUnreachable(e)) throw e;
        /* unreadable or vanished directory: skip it */
      } finally {
        active--;
        onProgress?.(++scanned);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
}

/* ──────────────────────────── mutations ───────────────────────────── */

function assertCreated(created: boolean, name: string) {
  if (!created) throw new DfsError('exists', `“${name}” already exists, or the storage server couldn’t create it.`);
}

export async function createFolder(dir: string, name: string): Promise<void> {
  const created = await withLock(dir, true, () => naming.createDirectory(join(dir, name)));
  assertCreated(created, name);
  bumpRevision();
}

export async function createFile(dir: string, name: string): Promise<void> {
  const created = await withLock(dir, true, () => naming.createFile(join(dir, name)));
  assertCreated(created, name);
  invalidateMeta();
  bumpRevision();
}

/** Deletes a file or a folder (recursively, on the server side). */
export async function remove(path: string): Promise<void> {
  const deleted = await withLock(parentOf(path), true, () => naming.delete(path));
  invalidateMeta();
  bumpRevision();
  if (!deleted) throw new DfsError('io', `Couldn’t delete “${basename(path)}”. A storage server may be offline.`);
}

/** Renames or moves; the server does its own locking. */
export async function moveEntry(from: string, to: string): Promise<void> {
  const moved = await naming.rename(from, to);
  invalidateMeta();
  bumpRevision();
  if (!moved) throw new DfsError('io', `Couldn’t move “${basename(from)}”. The destination may already exist.`);
}

/** Copies a file, or a folder recursively, into `dir`. */
export async function copyEntry(entry: FsEntry, dir: string): Promise<void> {
  if (entry.isDirectory) {
    if (dir === entry.path || dir.startsWith(`${entry.path}/`)) throw new DfsError('io', 'A folder can’t be copied into itself.');
    const children = await listDirectory(entry.path);
    await createFolder(dir, entry.name);
    for (const child of children) await copyEntry(child, join(dir, entry.name));
  } else {
    const { blob } = await readFile(entry.path);
    await uploadFile(new File([blob], entry.name), dir, entry.name, { conflict: 'keep-both' });
  }
}

/** `mkdir -p`: creates every missing directory along `path`. */
export async function ensureDirectory(path: string): Promise<void> {
  let current = ROOT;
  for (const part of path.split('/').filter(Boolean)) {
    const next = join(current, part);
    // false means it already exists (or is a file); either way the next step reveals problems.
    await withLock(current, true, () => naming.createDirectory(next));
    current = next;
  }
  bumpRevision();
}

export type ConflictPolicy = 'replace' | 'keep-both';

export interface UploadOptions {
  conflict: ConflictPolicy;
  onProgress?: (written: number, total: number) => void;
  signal?: AbortSignal;
}

/**
 * Uploads one file: create it on the naming server (parent locked exclusively),
 * then write it in 1 MiB chunks to the storage server while holding the file
 * exclusively. A failed or cancelled upload removes the half-written file.
 * @returns the final file name (differs from `name` when "keep both" renamed it).
 */
export async function uploadFile(file: File, dir: string, name: string, options: UploadOptions): Promise<string> {
  const { conflict, onProgress, signal } = options;
  let finalName = name;

  try {
    await createFile(dir, name);
  } catch (e) {
    if (!(e instanceof DfsError && e.kind === 'exists')) throw e;
    if (conflict === 'replace') {
      await remove(join(dir, name));
      await createFile(dir, name);
    } else {
      finalName = await createUnique(dir, name);
    }
  }

  const path = join(dir, finalName);
  try {
    if (file.size > 0) {
      await withLock(path, true, async () => {
        const endpoint = { current: await naming.getStorage(path, { signal }) };
        recordNode(endpoint.current, path);
        for (let offset = 0; offset < file.size; offset += CHUNK) {
          if (signal?.aborted) throw abortError();
          const slice = file.slice(offset, Math.min(offset + CHUNK, file.size));
          const data = await toBase64(slice);
          const ok = await renewing(path, endpoint, signal, (e) => storage.write(e, path, offset, data, { signal }));
          if (!ok) throw new DfsError('io', 'The storage server rejected a chunk.');
          onProgress?.(Math.min(offset + CHUNK, file.size), file.size);
        }
      });
    }
    invalidateMeta();
    bumpRevision();
  } catch (e) {
    await remove(path).catch(() => undefined); // do not leave a truncated file behind
    throw e;
  }
  return finalName;
}

async function createUnique(dir: string, name: string): Promise<string> {
  for (let n = 1; n < 100; n++) {
    const candidate = numberedName(name, n);
    try {
      await createFile(dir, candidate);
      return candidate;
    } catch (e) {
      if (!(e instanceof DfsError && e.kind === 'exists')) throw e;
    }
  }
  throw new DfsError('exists', `Couldn’t find a free name for “${name}”.`);
}

/* ───────────────────────────── reading ────────────────────────────── */

export interface FileContent {
  blob: Blob;
  size: number;
  server: string;
}

/** Reads a whole file under a shared lock, in 1 MiB chunks, reporting progress. */
export function readFile(
  path: string,
  options: { signal?: AbortSignal; onProgress?: (read: number, total: number) => void } = {},
): Promise<FileContent> {
  const { signal, onProgress } = options;
  return withLock(path, false, async () => {
    const endpoint = { current: await naming.getStorage(path, { signal }) };
    recordNode(endpoint.current, path);
    const size = await renewing(path, endpoint, signal, (e) => storage.size(e, path, { signal }));
    onProgress?.(0, size);
    const parts: Blob[] = [];
    for (let offset = 0; offset < size; offset += CHUNK) {
      const length = Math.min(CHUNK, size - offset);
      parts.push(await fromBase64(await renewing(path, endpoint, signal, (e) => storage.read(e, path, offset, length, { signal }))));
      onProgress?.(offset + length, size);
    }
    return { blob: new Blob(parts), size, server: endpointKey(endpoint.current) };
  });
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ──────────────────────── Base64 ⇄ binary helpers ──────────────────────── */

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve((reader.result as string).split(',', 2)[1] ?? '');
    reader.readAsDataURL(blob);
  });
}

async function fromBase64(data: string): Promise<Blob> {
  if (!data) return new Blob([]);
  const response = await fetch(`data:application/octet-stream;base64,${data}`);
  return response.blob();
}

/* ─────────────────────── liveness & cluster scan ─────────────────────── */

export interface Probe { online: boolean; latency?: number }

/** Any HTTP answer proves the server is alive; only network failures mean "down". */
const answered = (e: unknown) => e instanceof DfsError && !['unreachable', 'timeout'].includes(e.kind) && e.status !== 403;

export async function probeNaming(): Promise<Probe> {
  const started = performance.now();
  try {
    await naming.isValidPath(ROOT, { timeoutMs: 4000 });
    return { online: true, latency: performance.now() - started };
  } catch (e) {
    return answered(e) ? { online: true, latency: performance.now() - started } : { online: false };
  }
}

export async function probeStorage(endpoint: StorageEndpoint, samplePath: string): Promise<Probe> {
  const started = performance.now();
  try {
    await storage.size(endpoint, samplePath, { timeoutMs: 4000 });
    return { online: true, latency: performance.now() - started };
  } catch (e) {
    // 404 = file moved by replication/invalidation, but the server did answer.
    return answered(e) ? { online: true, latency: performance.now() - started } : { online: false };
  }
}

export interface NodeSummary {
  key: string;
  endpoint: StorageEndpoint;
  samplePath: string;
  files: number;
  bytes: number;
  online: boolean;
  latency?: number;
}

export interface ClusterScan {
  nodes: NodeSummary[];
  files: number;
  folders: number;
  bytes: number;
  scannedAt: number;
}

/**
 * Walks the whole tree, asks the naming server where each file lives and probes
 * every storage server found. Only servers hosting at least one file can be
 * discovered this way, because the naming server exposes no server listing.
 */
export async function scanCluster(signal?: AbortSignal, onProgress?: (done: number, total: number) => void): Promise<ClusterScan> {
  const files: string[] = [];
  let folders = 0;
  await walkTree({
    signal,
    onEntries: (entries) => {
      for (const e of entries) e.isDirectory ? folders++ : files.push(e.path);
    },
  });

  const byNode = new Map<string, NodeSummary>();
  let done = 0;
  await mapLimit(files, 6, async (path) => {
    try {
      const endpoint = await naming.getStorage(path, { signal });
      recordNode(endpoint, path);
      const key = endpointKey(endpoint);
      const node = byNode.get(key) ?? { key, endpoint, samplePath: path, files: 0, bytes: 0, online: false };
      byNode.set(key, node);
      node.files++;
      try {
        node.bytes += await storage.size(endpoint, path, { signal });
      } catch (e) {
        if (isAbort(e)) throw e;
      }
    } catch (e) {
      if (isAbort(e)) throw e;
    } finally {
      onProgress?.(++done, files.length);
    }
  }, signal);

  // servers that hold no file are listed too
  for (const endpoint of await naming.storages({ signal })) {
    const key = endpointKey(endpoint);
    if (!byNode.has(key)) byNode.set(key, { key, endpoint, samplePath: ROOT, files: 0, bytes: 0, online: false });
  }
  const nodes = [...byNode.values()];
  await Promise.all(nodes.map(async (n) => Object.assign(n, await probeStorage(n.endpoint, n.samplePath))));
  nodes.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  return { nodes, files: files.length, folders, bytes: nodes.reduce((s, n) => s + n.bytes, 0), scannedAt: Date.now() };
}
