import { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ClusterProvider } from '@/context/ClusterContext';
import { ToastProvider } from '@/context/ToastContext';
import { UploadProvider, useUpload } from '@/context/UploadContext';
import { navigate, useRoute } from '@/hooks/useRoute';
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

export default function App() {
  return (
    <ToastProvider>
      <ClusterProvider>
        <UploadProvider>
          <Routes />
        </UploadProvider>
      </ClusterProvider>
    </ToastProvider>
  );
}
