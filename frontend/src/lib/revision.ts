import { useSyncExternalStore } from 'react';

/**
 * A global "the file system changed" counter. Mutations (create, delete, upload)
 * bump it; views that depend on listings re-fetch when it changes.
 */
let revision = 0;
const listeners = new Set<() => void>();

export function bumpRevision() {
  revision += 1;
  listeners.forEach((l) => l());
}

export function useRevision(): number {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => revision,
  );
}
