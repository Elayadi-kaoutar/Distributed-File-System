import { Download, Eye, FolderOpen, MoreHorizontal, Trash2 } from 'lucide-react';
import type { FsEntry } from '@/api/fileSystem';
import { IconButton } from '@/components/ui/Button';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';

export interface EntryActions {
  onOpen: (entry: FsEntry) => void;
  onDownload: (entry: FsEntry) => void;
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
      <MenuSeparator />
      <MenuItem icon={<Trash2 className="h-4 w-4" />} danger onSelect={() => actions.onDelete([entry])}>Delete</MenuItem>
    </Menu>
  );
}
