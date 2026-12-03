import { useCallback, useState, type ReactNode } from 'react';
import type { UploadItem } from '@/lib/dropItems';
import { DropOverlay } from '@/components/upload/DropOverlay';
import { UploadPanel } from '@/components/upload/UploadPanel';
import type { Route } from '@/hooks/useRoute';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

interface AppShellProps {
  route: Route;
  query: string;
  onQueryChange: (q: string) => void;
  onSearch: (q: string) => void;
  dropTarget: string | null;
  onDropItems: (items: UploadItem[]) => void;
  children: ReactNode;
}

export function AppShell({ route, query, onQueryChange, onSearch, dropTarget, onDropItems, children }: AppShellProps) {
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  return (
    <div className="flex h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-pop">Skip to content</a>
      <Sidebar route={route} open={navOpen} onClose={closeNav} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          query={query} onQueryChange={onQueryChange} onSearch={onSearch} onOpenNav={() => setNavOpen(true)}
          scopeHint={route.view === 'files' ? 'Filtering the current folder as you type.' : undefined}
        />
        <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8">{children}</div>
        </main>
      </div>
      <UploadPanel />
      <DropOverlay targetLabel={dropTarget} onItems={onDropItems} />
    </div>
  );
}
