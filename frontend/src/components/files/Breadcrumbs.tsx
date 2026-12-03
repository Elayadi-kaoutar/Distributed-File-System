import { ChevronRight, Home, MoreHorizontal } from 'lucide-react';
import { filesHref } from '@/hooks/useRoute';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { cn } from '@/lib/cn';
import { segments } from '@/lib/path';

interface Crumb { name: string; path: string }

/** Folder path as the page title. Long paths collapse their middle into a ⋯ menu. */
export function Breadcrumbs({ path }: { path: string }) {
  const parts = segments(path);
  const crumbs: Crumb[] = parts.map((name, i) => ({ name, path: '/' + parts.slice(0, i + 1).join('/') }));
  const collapse = crumbs.length > 3;
  const hidden = collapse ? crumbs.slice(0, -2) : [];
  const visible = collapse ? crumbs.slice(-2) : crumbs;

  const link = 'focus-ring truncate rounded-md px-1.5 py-0.5 text-ink-3 transition-colors hover:bg-subtle hover:text-ink';
  const Sep = () => <ChevronRight className="h-4 w-4 shrink-0 text-line-strong" aria-hidden />;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-0.5 text-xl font-semibold tracking-tight sm:text-[22px]">
        <li className="flex shrink-0 items-center">
          {crumbs.length === 0
            ? <span aria-current="page" className="flex items-center gap-2 px-1.5 py-0.5 text-ink"><Home className="h-5 w-5 text-ink-3" aria-hidden />All files</span>
            : <a href={filesHref('/')} className={cn(link, 'flex items-center gap-2')} aria-label="All files"><Home className="h-5 w-5" /></a>}
        </li>
        {hidden.length > 0 && (
          <li className="flex items-center gap-0.5">
            <Sep />
            <Menu align="start" width={240} trigger={<button aria-label="Show hidden folders" className={cn(link, 'flex h-7 items-center')}><MoreHorizontal className="h-5 w-5" /></button>}>
              {hidden.map((c) => <MenuItem key={c.path} onSelect={() => { window.location.hash = filesHref(c.path); }}>{c.name}</MenuItem>)}
            </Menu>
          </li>
        )}
        {visible.map((c, i) => {
          const last = i === visible.length - 1;
          return (
            <li key={c.path} className="flex min-w-0 items-center gap-0.5">
              <Sep />
              {last
                ? <span aria-current="page" className="truncate px-1.5 py-0.5 text-ink" title={c.name}>{c.name}</span>
                : <a href={filesHref(c.path)} className={cn(link, 'max-w-[10rem]')} title={c.name}>{c.name}</a>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
