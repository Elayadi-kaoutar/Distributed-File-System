import { Download, Eye, FolderInput, FolderOpen, Pencil, Copy, MoreHorizontal, Trash2 } from 'lucide-react';
import type { FsEntry } from '@/api/fileSystem';
import { IconButton } from '@/components/ui/Button';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';

export interface EntryActions {
  onOpen: (entry: FsEntry) => void;
  onDownload: (entry: FsEntry) => void;
  onTransfer: (entry: FsEntry, mode: 'rename' | 'move' | 'copy') => void;
  onDelete: (entries: FsEntry[]) => void;
}

/** The ⋯ menu shared by cards and rows. */
export function EntryMenu({ entry, actions, className }: { entry: FsEntry; actions: EntryActions; className?: string }) {
  return (
    <Menu
      trigger={(
        <IconButton label={`Actions for ${entry.name}`} size="sm" className={className}>
          <MoreHorizontal className="h-4 w-4" />
        </IconButton>
      )}
    >
      <MenuItem icon={entry.isDirectory ? <FolderOpen className="h-4 w-4" /> : <Eye className="h-4 w-4" />} onSelect={() => actions.onOpen(entry)}>
        {entry.isDirectory ? 'Open folder' : 'Preview'}
      </MenuItem>
      {!entry.isDirectory && (
        <MenuItem icon={<Download className="h-4 w-4" />} onSelect={() => actions.onDownload(entry)}>Download</MenuItem>
      )}
      <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => actions.onTransfer(entry, 'rename')}>Rename</MenuItem>
      <MenuItem icon={<FolderInput className="h-4 w-4" />} onSelect={() => actions.onTransfer(entry, 'move')}>Move to…</MenuItem>
      <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => actions.onTransfer(entry, 'copy')}>Copy to…</MenuItem>
      <MenuSeparator />
      <MenuItem icon={<Trash2 className="h-4 w-4" />} danger onSelect={() => actions.onDelete([entry])}>Delete</MenuItem>
    </Menu>
  );
}
