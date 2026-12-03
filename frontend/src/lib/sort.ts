import type { FileMeta, FsEntry } from '@/api/fileSystem';
import { extensionOf } from './fileTypes';

export type SortKey = 'name' | 'size' | 'type';
export type SortDir = 'asc' | 'desc';

export const SORT_LABEL: Record<SortKey, string> = { name: 'Name', size: 'Size', type: 'Type' };

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Folders always come first; then the chosen key. Unknown sizes sink to the bottom. */
export function sortEntries(
  entries: FsEntry[],
  meta: Record<string, FileMeta | 'unavailable'>,
  key: SortKey,
  dir: SortDir,
): FsEntry[] {
  const sign = dir === 'asc' ? 1 : -1;
  const sizeOf = (e: FsEntry) => { const m = meta[e.path]; return m && m !== 'unavailable' ? m.size : -1; };
  return [...entries].sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    let result = 0;
    if (key === 'size' && !a.isDirectory) {
      const sa = sizeOf(a), sb = sizeOf(b);
      if (sa < 0 !== sb < 0) return sa < 0 ? 1 : -1; // unknown last regardless of direction
      result = sa - sb;
    } else if (key === 'type' && !a.isDirectory) {
      result = collator.compare(extensionOf(a.name), extensionOf(b.name));
    }
    if (result) return result * sign;
    return collator.compare(a.name, b.name) * (key === 'name' ? sign : 1); // ties: name ascending
  });
}
