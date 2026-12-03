import { useEffect, useMemo, useState } from 'react';
import { FilePlus, FolderPlus, FolderUp, FileUp, Plus, RefreshCw, Upload } from 'lucide-react';
import { createFile, createFolder } from '@/api/fileSystem';
import { useCluster } from '@/context/ClusterContext';
import { useUpload } from '@/context/UploadContext';
import { useToast } from '@/context/ToastContext';
import { useDirectory } from '@/hooks/useDirectory';
import { useEntryActions } from '@/hooks/useEntryActions';
import { navigate } from '@/hooks/useRoute';
import { usePersistedState } from '@/hooks/usePersistedState';
import { NameDialog } from '@/components/dialogs/NameDialog';
import { UploadDialog } from '@/components/dialogs/UploadDialog';
import { Breadcrumbs } from '@/components/files/Breadcrumbs';
import { FileGrid, FileList, ViewSkeleton } from '@/components/files/FileViews';
import { useFilePickers } from '@/components/files/FilePickers';
import { SelectionBar, SortMenu, ViewToggle, type ViewMode } from '@/components/files/Toolbar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { EmptyFolderArt, NoResultsArt, OfflineArt } from '@/components/ui/Illustrations';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';
import type { Status } from '@/components/ui/StatusDot';
import { plural } from '@/lib/format';
import { sortEntries, type SortDir, type SortKey } from '@/lib/sort';
import { ROOT } from '@/lib/path';

interface FilesPageProps {
  path: string;
  filter: string;
  onClearFilter: () => void;
}

export function FilesPage({ path, filter, onClearFilter }: FilesPageProps) {
  const toast = useToast();
  const { enqueue } = useUpload();
  const { nodes, refresh } = useCluster();
  const { entries, meta, error, loading, reload } = useDirectory(path);

  const [view, setView] = usePersistedState<ViewMode>('dfs.view', 'grid', ['grid', 'list']);
  const [sortKey, setSortKey] = usePersistedState<SortKey>('dfs.sortKey', 'name', ['name', 'size', 'type']);
  const [sortDir, setSortDir] = usePersistedState<SortDir>('dfs.sortDir', 'asc', ['asc', 'desc']);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<'folder' | 'file' | 'upload' | null>(null);

  useEffect(() => setSelected(new Set()), [path]);

  const { actions, dialogs } = useEntryActions((paths) => setSelected((s) => new Set([...s].filter((p) => !paths.includes(p)))));
  const pickers = useFilePickers((items) => void enqueue(items, path));

  const statusOf = (server: string): Status => nodes.find((n) => n.key === server)?.status ?? 'checking';
  const q = filter.trim().toLowerCase();
  const visible = useMemo(() => {
    const filtered = (entries ?? []).filter((e) => !q || e.name.toLowerCase().includes(q));
    return sortEntries(filtered, meta, sortKey, sortDir);
  }, [entries, meta, q, sortKey, sortDir]);

  const toggle = (p: string) => setSelected((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });
  const onSort = (key: SortKey) => (key === sortKey ? setSortDir(sortDir === 'asc' ? 'desc' : 'asc') : (setSortKey(key), setSortDir('asc')));

  const folders = (entries ?? []).filter((e) => e.isDirectory).length;
  const files = (entries ?? []).length - folders;
  const existing = (entries ?? []).map((e) => e.name);

  const body = (() => {
    if (error && !entries) {
      const kind = (error as { kind?: string }).kind;
      if (kind === 'not-found') return (
        <EmptyState illustration={<NoResultsArt />} title="This folder doesn’t exist" description="It may have been deleted or moved." actions={<Button variant="primary" onClick={() => navigate({ view: 'files', path: ROOT })}>Go to all files</Button>} />
      );
      return (
        <EmptyState illustration={<OfflineArt />} title={kind === 'unreachable' ? 'Can’t reach the naming server' : 'Couldn’t load this folder'}
          description={kind === 'unreachable' ? 'Make sure the naming server is running and the UI server points at it, then try again.' : error.message}
          actions={<Button variant="primary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => { reload(); void refresh(); }}>Try again</Button>} />
      );
    }
    if (!entries) return <ViewSkeleton view={view} />;
    if (entries.length === 0) return (
      <div className="rounded-2xl border border-dashed border-line-strong bg-surface/50">
        <EmptyState illustration={<EmptyFolderArt />} title="This folder is empty" description="Drag files here to upload them, or create a folder to get organised."
          actions={<><Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => setDialog('upload')}>Upload files</Button><Button icon={<FolderPlus className="h-4 w-4" />} onClick={() => setDialog('folder')}>New folder</Button></>} />
      </div>
    );
    if (visible.length === 0) return (
      <EmptyState illustration={<NoResultsArt />} title={`No items match “${filter.trim()}”`} description="Nothing in this folder has that name. Press Enter in the search box to look in every folder."
        actions={<Button onClick={onClearFilter}>Clear filter</Button>} />
    );
    const props = { entries: visible, meta, selected, onToggle: toggle, actions, statusOf };
    return view === 'grid' ? <FileGrid {...props} /> : <FileList {...props} sort={{ key: sortKey, dir: sortDir, onChange: onSort }} />;
  })();

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Breadcrumbs path={path} />
          <p className="mt-1.5 px-1.5 text-[13px] text-ink-3" aria-live="polite">
            {entries ? (q ? `${plural(visible.length, 'match', 'matches')} in this folder` : `${plural(folders, 'folder')} · ${plural(files, 'file')}`) 
              : error ? 'Unavailable' : 'Loading…'}
            {loading && entries && ' · Refreshing'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={<Upload className="h-4 w-4" />} onClick={() => setDialog('upload')}>Upload</Button>
          <Menu width={220} trigger={<Button variant="primary" icon={<Plus className="h-4 w-4" />}>New</Button>}>
            <MenuItem icon={<FolderPlus className="h-4 w-4" />} onSelect={() => setDialog('folder')}>New folder</MenuItem>
            <MenuItem icon={<FilePlus className="h-4 w-4" />} onSelect={() => setDialog('file')}>New empty file</MenuItem>
            <MenuSeparator />
            <MenuItem icon={<FileUp className="h-4 w-4" />} onSelect={pickers.openFiles}>Upload files</MenuItem>
            <MenuItem icon={<FolderUp className="h-4 w-4" />} onSelect={pickers.openFolder}>Upload folder</MenuItem>
          </Menu>
        </div>
      </div>

      <div className="mb-4 mt-6 flex min-h-8 items-center justify-between gap-3">
        <div>{selected.size > 0 && <SelectionBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={() => actions.onDelete(visible.filter((e) => selected.has(e.path)))} />}</div>
        <div className="ml-auto flex items-center gap-2">
          <SortMenu sortKey={sortKey} dir={sortDir} onChange={(k, d) => { setSortKey(k); setSortDir(d); }} />
          <ViewToggle value={view} onChange={setView} />
        </div>
      </div>

      {body}
      {pickers.inputs}
      {dialogs}

      <UploadDialog open={dialog === 'upload'} targetPath={path} onClose={() => setDialog(null)} onItems={(items) => void enqueue(items, path)} />
      <NameDialog
        open={dialog === 'folder'} onClose={() => setDialog(null)} title="New folder" description={<>Create a folder in <span className="font-medium text-ink-2">{path}</span>.</>}
        label="Folder name" placeholder="e.g. Reports" submitLabel="Create folder" existingNames={existing}
        onSubmit={async (name) => { await createFolder(path, name); toast.success(`Created folder “${name}”`); }}
      />
      <NameDialog
        open={dialog === 'file'} onClose={() => setDialog(null)} title="New empty file" description="The file is created on a storage server chosen by the naming server."
        label="File name" placeholder="e.g. notes.txt" submitLabel="Create file" existingNames={existing}
        onSubmit={async (name) => { await createFile(path, name); toast.success(`Created “${name}”`); }}
      />
    </div>
  );
}
