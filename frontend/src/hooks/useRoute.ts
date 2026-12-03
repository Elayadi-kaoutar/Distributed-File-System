import { useEffect, useState } from 'react';
import { normalize, segments } from '@/lib/path';

/** Hash routing keeps the app deployable behind any static server and gives free back/forward. */
export type Route =
  | { view: 'files'; path: string }
  | { view: 'servers' }
  | { view: 'search'; query: string };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const parts = raw.split('/').filter(Boolean).map((p) => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
  if (parts[0] === 'servers') return { view: 'servers' };
  if (parts[0] === 'search') return { view: 'search', query: parts.slice(1).join('/') };
  const rest = parts[0] === 'files' ? parts.slice(1) : parts;
  return { view: 'files', path: normalize('/' + rest.join('/')) };
}

export function routeHref(route: Route): string {
  switch (route.view) {
    case 'servers': return '#/servers';
    case 'search': return `#/search/${encodeURIComponent(route.query)}`;
    case 'files': return '#/files/' + segments(route.path).map(encodeURIComponent).join('/');
  }
}

export const filesHref = (path: string) => routeHref({ view: 'files', path });

export function navigate(route: Route) {
  window.location.hash = routeHref(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
