import { ArrowDown, ArrowUp } from 'lucide-react';
import type { FsEntry } from '@/api/fileSystem';
import type { MetaMap } from '@/hooks/useDirectory';
import { filesHref } from '@/hooks/useRoute';
import { Checkbox } from '@/components/ui/Checkbox';
import { StatusDot, type Status } from '@/components/ui/StatusDot';
import { cn } from '@/lib/cn';
import { extensionOf, typeLabel } from '@/lib/fileTypes';
import { formatBytes } from '@/lib/format';
import { parentOf } from '@/lib/path';
import type { SortDir, SortKey } from '@/lib/sort';
import { EntryMenu, type EntryActions } from './EntryMenu';
import { FileIcon } from './FileIcon';

export interface ViewProps {
  entries: FsEntry[];
  meta: MetaMap;
  selected: Set<string>;
  onToggle: (path: string) => void;
  actions: EntryActions;
  statusOf: (server: string) => Status;
  /** Search results show the containing folder. */
  showLocation?: boolean;
  sort?: { key: SortKey; dir: SortDir; onChange: (key: SortKey) => void };
}

/** Stretched link/button covering the whole card, so no interactive elements are nested. */
function Hit({ entry, actions }: { entry: FsEntry; actions: EntryActions }) {
  const cls = 'focus-ring absolute inset-0 z-[1] rounded-[inherit]'; // above content, below checkbox/menu (z-10)
  return entry.isDirectory
    ? <a href={filesHref(entry.path)} aria-label={`Open folder ${entry.name}`} title={entry.name} className={cls} />
    : <button onClick={() => actions.onOpen(entry)} aria-label={`Preview ${entry.name}`} title={entry.name} className={cls} />;
}

function Server({ server, statusOf }: { server?: string; statusOf: (s: string) => Status }) {
  if (!server) return <span className="text-ink-3">—</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-ink-3">
      <StatusDot status={statusOf(server)} />
      <span className="truncate font-mono text-xs">{server}</span>
    </span>
  );
}

const sizeText = (m: MetaMap[string] | undefined) => (m && m !== 'unavailable' ? formatBytes(m.size) : undefined);
const serverOf = (m: MetaMap[string] | undefined) => (m && m !== 'unavailable' ? m.server : undefined);

/* ────────────────────────────── Grid ────────────────────────────── */

export function FileGrid({ entries, meta, selected, onToggle, actions, statusOf }: ViewProps) {
  const folders = entries.filter((e) => e.isDirectory);
  const files = entries.filter((e) => !e.isDirectory);
  const grid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5';
  const heading = 'mb-2.5 text-[13px] font-medium text-ink-3';
  const anySelected = selected.size > 0;

  const select = (e: FsEntry) => (
    <div className={cn('absolute left-2.5 top-2.5 z-10 transition-opacity', selected.has(e.path) || anySelected ? 'opacity-100' : 'opacity-0 focus-within:opacity-100 group-hover:opacity-100')}>
      <Checkbox checked={selected.has(e.path)} onChange={() => onToggle(e.path)} label={`Select ${e.name}`} />
    </div>
  );

  return (
    <div className="space-y-7">
      {folders.length > 0 && (
        <section aria-label="Folders">
          {files.length > 0 && <h2 className={heading}>Folders</h2>}
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {folders.map((e) => (
              <div
                key={e.path}
                className={cn(
                  'group relative flex items-center gap-3 rounded-xl border bg-surface p-3 pl-3.5 shadow-card transition-all duration-150',
                  selected.has(e.path) ? 'border-accent ring-2 ring-accent/20' : 'border-line hover:-translate-y-px hover:border-line-strong hover:shadow-lift',
                )}
              >
                <Hit entry={e} actions={actions} />
                <FileIcon name={e.name} isDirectory />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink" title={e.name}>{e.name}</p>
                  <p className="text-xs text-ink-3">Folder</p>
                </div>
                {select(e)}
                <div className="relative z-10 -mr-1"><EntryMenu entry={e} actions={actions} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 max-sm:opacity-100" /></div>
              </div>
            ))}
          </div>
        </section>
      )}
      {files.length > 0 && (
        <section aria-label="Files">
          {folders.length > 0 && <h2 className={heading}>Files</h2>}
          <div className={grid}>
            {files.map((e) => {
              const m = meta[e.path];
              const ext = extensionOf(e.name);
              return (
                <div
                  key={e.path}
                  className={cn(
                    'group relative overflow-hidden rounded-xl border bg-surface shadow-card transition-all duration-150',
                    selected.has(e.path) ? 'border-accent ring-2 ring-accent/20' : 'border-line hover:-translate-y-px hover:border-line-strong hover:shadow-lift',
                  )}
                >
                  <Hit entry={e} actions={actions} />
                  <div className="relative flex h-28 items-center justify-center border-b border-line bg-subtle/60">
                    <FileIcon name={e.name} isDirectory={false} size="lg" />
                    {ext && <span className="absolute bottom-2 right-2.5 rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-3 ring-1 ring-line">{ext.slice(0, 5)}</span>}
                  </div>
                  {select(e)}
                  <div className="flex items-start gap-1 p-3 pr-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink" title={e.name}>{e.name}</p>
                      <div className="mt-1 flex h-4 items-center gap-2 text-xs text-ink-3">
                        {m === undefined ? <span className="skeleton h-2.5 w-20 rounded" />
                          : <><span className="shrink-0 whitespace-nowrap">{sizeText(m) ?? '—'}</span>{serverOf(m) && <span className="flex min-w-0 items-center gap-1.5"><StatusDot status={statusOf(serverOf(m)!)} /><span className="truncate font-mono">{serverOf(m)}</span></span>}</>}
                      </div>
                    </div>
                    <div className="relative z-10"><EntryMenu entry={e} actions={actions} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 max-sm:opacity-100" /></div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/* ────────────────────────────── List ────────────────────────────── */

const COLS = 'grid-cols-[22px_minmax(0,1fr)_32px] md:grid-cols-[22px_minmax(0,1fr)_96px_172px_32px] lg:grid-cols-[22px_minmax(0,1fr)_150px_96px_172px_32px]';

function HeaderCell({ label, k, sort, className }: { label: string; k?: SortKey; sort?: ViewProps['sort']; className?: string }) {
  const active = !!k && sort?.key === k;
  if (!k || !sort) return <span className={className}>{label}</span>;
  return (
    <button onClick={() => sort.onChange(k)} className={cn('focus-ring -mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:text-ink', active && 'text-ink', className)}>
      {label}
      {active && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
    </button>
  );
}

export function FileList({ entries, meta, selected, onToggle, actions, statusOf, showLocation, sort }: ViewProps) {
  const allSelected = entries.length > 0 && entries.every((e) => selected.has(e.path));
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card" role="table" aria-label="Files">
      <div role="row" className={cn('grid items-center gap-x-4 border-b border-line bg-canvas/70 px-4 py-2.5 text-xs font-medium text-ink-3', COLS)}>
        <Checkbox
          checked={allSelected}
          onChange={() => entries.forEach((e) => (allSelected ? selected.has(e.path) && onToggle(e.path) : !selected.has(e.path) && onToggle(e.path)))}
          label="Select all"
        />
        <HeaderCell label="Name" k="name" sort={sort} />
        <HeaderCell label={showLocation ? 'Location' : 'Type'} k={showLocation ? undefined : 'type'} sort={sort} className="hidden lg:inline-flex" />
        <HeaderCell label="Size" k="size" sort={sort} className="hidden md:inline-flex" />
        <span className="hidden md:block">Stored on</span>
        <span />
      </div>
      <ul role="rowgroup" className="divide-y divide-line">
        {entries.map((e) => {
          const m = meta[e.path];
          const sel = selected.has(e.path);
          return (
            <li
              key={e.path}
              role="row"
              className={cn('group relative grid items-center gap-x-4 px-4 py-2 transition-colors duration-100', COLS, sel ? 'bg-accent-soft/60' : 'hover:bg-subtle/60')}
            >
              <Hit entry={e} actions={actions} />
              <div className="relative z-10"><Checkbox checked={sel} onChange={() => onToggle(e.path)} label={`Select ${e.name}`} /></div>
              <div className="flex min-w-0 items-center gap-3">
                <FileIcon name={e.name} isDirectory={e.isDirectory} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink" title={e.name}>{e.name}</p>
                  <p className="truncate text-xs text-ink-3 md:hidden">
                    {showLocation ? parentOf(e.path) : typeLabel(e.name, e.isDirectory)}
                    {!e.isDirectory && ` · ${sizeText(m) ?? (m === undefined ? '…' : '—')}`}
                  </p>
                </div>
              </div>
              <span className="hidden truncate text-[13px] text-ink-3 lg:block" title={showLocation ? parentOf(e.path) : undefined}>
                {showLocation ? parentOf(e.path) : typeLabel(e.name, e.isDirectory)}
              </span>
              <span className="hidden text-[13px] tabular-nums text-ink-3 md:block">
                {e.isDirectory ? '—' : m === undefined ? <span className="skeleton inline-block h-2.5 w-12 rounded" /> : sizeText(m) ?? '—'}
              </span>
              <span className="hidden min-w-0 text-[13px] md:block">
                {e.isDirectory ? <span className="text-ink-3">—</span> : m === undefined ? <span className="skeleton inline-block h-2.5 w-24 rounded" /> : <Server server={serverOf(m)} statusOf={statusOf} />}
              </span>
              <div className="relative z-10"><EntryMenu entry={e} actions={actions} className="md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 md:aria-expanded:opacity-100" /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ────────────────────────────── Skeletons ────────────────────────────── */

export function ViewSkeleton({ view }: { view: 'grid' | 'list' }) {
  if (view === 'list') {
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-surface" aria-busy aria-label="Loading">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
            <div className="skeleton h-8 w-8 rounded-lg" />
            <div className="skeleton h-3 rounded" style={{ width: `${30 + ((i * 17) % 35)}%` }} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" aria-busy aria-label="Loading">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="skeleton h-28" />
          <div className="space-y-2 p-3"><div className="skeleton h-3 w-3/4 rounded" /><div className="skeleton h-2.5 w-1/2 rounded" /></div>
        </div>
      ))}
    </div>
  );
}
