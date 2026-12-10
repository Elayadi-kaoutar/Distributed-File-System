import { useCallback, useState } from 'react';
import { copyEntry, moveEntry, readFile, remove, saveBlob, type FsEntry } from '@/api/fileSystem';
import { describeError } from '@/api/http';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { PreviewDialog } from '@/components/dialogs/PreviewDialog';
import type { EntryActions } from '@/components/files/EntryMenu';
import { useToast } from '@/context/ToastContext';
import { formatBytes, plural } from '@/lib/format';
import { join, parentOf, validateName } from '@/lib/path';
import { navigate } from './useRoute';

/** Open / preview / download / delete behaviour shared by the Files and Search pages. */
export function useEntryActions(onDeleted?: (paths: string[]) => void) {
  const toast = useToast();
  const [preview, setPreview] = useState<FsEntry | null>(null);
  const [toDelete, setToDelete] = useState<FsEntry[] | null>(null);

  const onOpen = useCallback((e: FsEntry) => {
    if (e.isDirectory) navigate({ view: 'files', path: e.path });
    else setPreview(e);
  }, []);

  const onDownload = useCallback(async (e: FsEntry) => {
    const id = toast.show({ type: 'loading', title: `Downloading ${e.name}`, description: 'Locating file…', progress: 0 });
    try {
      const { blob, size } = await readFile(e.path, {
        onProgress: (read, total) => toast.update(id, { progress: total ? read / total : 1, description: `${formatBytes(read)} of ${formatBytes(total)}` }),
      });
      saveBlob(blob, e.name);
      toast.update(id, { type: 'success', title: 'Download ready', description: `${e.name} · ${formatBytes(size)}`, progress: undefined });
    } catch (err) {
      toast.update(id, { type: 'error', title: `Couldn’t download ${e.name}`, description: describeError(err), progress: undefined });
    }
  }, [toast]);

  const onTransfer = useCallback(async (e: FsEntry, mode: 'rename' | 'move' | 'copy') => {
    const input = window.prompt(
      mode === 'rename' ? 'New name' : 'Destination folder (e.g. /docs, or / for the root)',
      mode === 'rename' ? e.name : parentOf(e.path),
    )?.trim();
    if (!input) return;
    try {
      if (mode === 'rename') {
        const problem = validateName(input);
        if (problem) throw new Error(problem);
        if (input === e.name) return;
        await moveEntry(e.path, join(parentOf(e.path), input));
      } else {
        const dir = '/' + input.split('/').filter(Boolean).join('/');
        if (mode === 'move') await moveEntry(e.path, join(dir, e.name));
        else await copyEntry(e, dir);
      }
      toast.success(`Done: “${e.name}”`);
      if (mode !== 'copy') onDeleted?.([e.path]);
    } catch (err) {
      toast.show({ type: 'error', title: `Couldn’t ${mode} ${e.name}`, description: describeError(err) });
    }
  }, [toast, onDeleted]);

  const actions: EntryActions = { onOpen, onDownload, onTransfer, onDelete: setToDelete };

  const confirmDelete = async () => {
    const targets = toDelete ?? [];
    const failures: string[] = [];
    for (const t of targets) {
      try { await remove(t.path); } catch (err) { failures.push(`${t.name}: ${describeError(err)}`); }
    }
    const deleted = targets.filter((t) => !failures.some((f) => f.startsWith(`${t.name}:`)));
    if (deleted.length) { toast.success(deleted.length === 1 ? `Deleted “${deleted[0].name}”` : `Deleted ${plural(deleted.length, 'item')}`); onDeleted?.(deleted.map((d) => d.path)); }
    if (failures.length) throw new Error(failures.join(' · '));
  };

  const single = toDelete?.length === 1 ? toDelete[0] : null;
  const dialogs = (
    <>
      <PreviewDialog entry={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={!!toDelete}
        danger
        title={single ? `Delete “${single.name}”?` : `Delete ${plural(toDelete?.length ?? 0, 'item')}?`}
        description={single?.isDirectory
          ? 'This folder and everything inside it will be permanently removed from the storage servers.'
          : 'This permanently removes the data from the storage servers. This can’t be undone.'}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  );
  return { actions, dialogs };
}
