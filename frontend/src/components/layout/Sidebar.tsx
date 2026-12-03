import { useEffect } from 'react';
import { Folder, HardDrive, Server, X } from 'lucide-react';
import { useDirectory } from '@/hooks/useDirectory';
import { filesHref, type Route } from '@/hooks/useRoute';
import { IconButton } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { cn } from '@/lib/cn';
import { ClusterCard } from './ClusterCard';

interface SidebarProps {
  route: Route;
  open: boolean;
  onClose: () => void;
}

const navItem = (active: boolean) => cn(
  'focus-ring flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors',
  active ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink',
);

export function Sidebar({ route, open, onClose }: SidebarProps) {
  const { entries } = useDirectory('/', { withMeta: false });
  const folders = (entries ?? []).filter((e) => e.isDirectory).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 12);
  const currentTop = route.view === 'files' ? '/' + (route.path.split('/')[1] ?? '') : null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open && <div className="fixed inset-0 z-30 animate-fade bg-ink/40 backdrop-blur-[2px] lg:hidden" onClick={onClose} aria-hidden />}
      <aside
        aria-label="Primary"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col border-r border-line bg-canvas transition-transform duration-200 ease-out',
          'lg:static lg:z-auto lg:w-[260px] lg:shrink-0 lg:translate-x-0',
          open ? 'translate-x-0 shadow-pop' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <a href={filesHref('/')} className="focus-ring rounded-lg" aria-label="DFS Drive home"><Logo /></a>
          <IconButton label="Close menu" size="sm" onClick={onClose} className="lg:hidden"><X className="h-4 w-4" /></IconButton>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-2">
          <div className="space-y-0.5">
            <a href={filesHref('/')} onClick={onClose} aria-current={route.view !== 'servers' && (route.view !== 'files' || route.path === '/') ? 'page' : undefined}
               className={navItem(route.view === 'files' && route.path === '/')}>
              <HardDrive className="h-[18px] w-[18px]" /> All files
            </a>
            <a href="#/servers" onClick={onClose} aria-current={route.view === 'servers' ? 'page' : undefined} className={navItem(route.view === 'servers')}>
              <Server className="h-[18px] w-[18px]" /> Storage servers
            </a>
          </div>

          {folders.length > 0 && (
            <div>
              <p className="mb-1.5 px-2.5 text-xs font-medium text-ink-3">Folders</p>
              <ul className="space-y-0.5">
                {folders.map((f) => (
                  <li key={f.path}>
                    <a href={filesHref(f.path)} onClick={onClose} className={navItem(currentTop === f.path && route.view === 'files' && route.path !== '/')} title={f.name}>
                      <Folder className="h-[18px] w-[18px] shrink-0 text-ink-3" />
                      <span className="truncate">{f.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </nav>

        <div className="p-3"><ClusterCard /></div>
      </aside>
    </>
  );
}
