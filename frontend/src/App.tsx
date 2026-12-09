import { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { LogoMark } from '@/components/ui/Logo';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ClusterProvider } from '@/context/ClusterContext';
import { ToastProvider } from '@/context/ToastContext';
import { UploadProvider, useUpload } from '@/context/UploadContext';
import { navigate, useRoute } from '@/hooks/useRoute';
import { AuthPage } from '@/pages/AuthPage';
import { FilesPage } from '@/pages/FilesPage';
import { SearchPage } from '@/pages/SearchPage';
import { ServersPage } from '@/pages/ServersPage';

function Routes() {
  const route = useRoute();
  const { enqueue } = useUpload();
  const [query, setQuery] = useState('');
  const filesPath = route.view === 'files' ? route.path : null;
  const searchQuery = route.view === 'search' ? route.query : null;

  // The filter belongs to one folder; the search box mirrors the active search.
  useEffect(() => { if (filesPath !== null) setQuery(''); }, [filesPath]);
  useEffect(() => { if (searchQuery !== null) setQuery(searchQuery); }, [searchQuery]);
  useEffect(() => { if (route.view === 'servers') setQuery(''); }, [route.view]);
  useEffect(() => {
    document.title = route.view === 'servers' ? 'Storage servers · DFS Drive' : route.view === 'search' ? `Search · DFS Drive` : `${route.path === '/' ? 'All files' : route.path.split('/').pop()} · DFS Drive`;
  }, [route]);

  return (
    <AppShell
      route={route}
      query={query}
      onQueryChange={setQuery}
      onSearch={(q) => navigate({ view: 'search', query: q })}
      dropTarget={filesPath}
      onDropItems={(items) => filesPath && void enqueue(items, filesPath)}
    >
      {route.view === 'files' && <FilesPage key={route.path} path={route.path} filter={query} onClearFilter={() => setQuery('')} />}
      {route.view === 'search' && <SearchPage query={route.query} />}
      {route.view === 'servers' && <ServersPage />}
    </AppShell>
  );
}

function Splash({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 px-4 text-center">
      <LogoMark className="h-10 w-10" />
      {message ? <p className="max-w-sm text-sm text-ink-2">{message}</p> : <p className="text-sm text-ink-3">Loading…</p>}
      {onRetry && <Button variant="primary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Decides what to show: the app, the sign-in page, or a waiting / error screen. */
function Gate() {
  const { state, retry } = useAuth();
  if (state.status === 'loading') return <Splash />;
  if (state.status === 'error') return <Splash message={state.message} onRetry={retry} />;
  if (state.status === 'anon') return <AuthPage notice={state.notice} />;
  // Keyed by user: signing in as someone else starts from a clean slate (contexts, caches, uploads).
  return (
    <ClusterProvider key={state.status === 'authed' ? state.session.username : 'open'}>
      <UploadProvider>
        <Routes />
      </UploadProvider>
    </ClusterProvider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </ToastProvider>
  );
}
