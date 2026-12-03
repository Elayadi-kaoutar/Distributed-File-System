import { ArrowDownAZ, ArrowUpAZ, LayoutGrid, List, Trash2, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/Menu';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { SORT_LABEL, type SortDir, type SortKey } from '@/lib/sort';

export type ViewMode = 'grid' | 'list';

export function ViewToggle({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  const item = (mode: ViewMode, label: string, Icon: typeof List) => (
    <button
      aria-label={label}
      title={label}
      aria-pressed={value === mode}
      onClick={() => onChange(mode)}
      className={cn('focus-ring flex h-7 w-8 items-center justify-center rounded-md transition-colors', value === mode ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink')}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
  return (
    <div role="group" aria-label="View mode" className="flex rounded-lg bg-subtle p-0.5">
      {item('grid', 'Grid view', LayoutGrid)}
      {item('list', 'List view', List)}
    </div>
  );
}

export function SortMenu({ sortKey, dir, onChange }: { sortKey: SortKey; dir: SortDir; onChange: (key: SortKey, dir: SortDir) => void }) {
  const DirIcon = dir === 'asc' ? ArrowDownAZ : ArrowUpAZ;
  return (
    <Menu
      align="end"
      width={200}
      trigger={<Button size="sm" icon={<DirIcon className="h-4 w-4" />}>{SORT_LABEL[sortKey]}</Button>}
    >
      <MenuLabel>Sort by</MenuLabel>
      {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
        <MenuItem key={k} selected={k === sortKey} onSelect={() => onChange(k, dir)}>{SORT_LABEL[k]}</MenuItem>
      ))}
      <MenuSeparator />
      <MenuItem selected={dir === 'asc'} onSelect={() => onChange(sortKey, 'asc')}>Ascending</MenuItem>
      <MenuItem selected={dir === 'desc'} onSelect={() => onChange(sortKey, 'desc')}>Descending</MenuItem>
    </Menu>
  );
}

export function SelectionBar({ count, onDelete, onClear }: { count: number; onDelete: () => void; onClear: () => void }) {
  return (
    <div className="flex h-8 items-center gap-2 rounded-lg bg-accent-soft pl-3 pr-1 text-[13px] font-medium text-accent-ink animate-pop" role="status">
      <span>{plural(count, 'item')} selected</span>
      <span className="mx-1 h-4 w-px bg-accent/25" />
      <Button size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={onDelete} className="!h-6 !px-2 text-bad hover:!bg-bad-soft hover:!text-bad">Delete</Button>
      <IconButton label="Clear selection" size="sm" onClick={onClear} className="!h-6 !w-6"><X className="h-3.5 w-3.5" /></IconButton>
    </div>
  );
}
