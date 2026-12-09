import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, type Session } from '@/api/auth';
import { resetFileSystemCache } from '@/api/fileSystem';
import { DfsError, setSessionExpiredHandler } from '@/api/http';
import { clearNodes } from '@/api/nodes';
import { navigate } from '@/hooks/useRoute';
import { setScopeRoot } from '@/lib/scope';

/**
 * - loading: asking the proxy who is signed in
 * - error:   the proxy / naming server could not be reached, so we cannot tell yet
 * - open:    the naming server runs without --auth: no sign-in, no prefix
 * - anon:    sign-in required (`notice` explains why we are back here, e.g. expiry)
 * - authed:  signed in
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'open' }
  | { status: 'anon'; notice?: string }
  | { status: 'authed'; session: Session };

interface AuthValue {
  state: AuthState;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Asks the server again (used by the "Try again" button). */
  retry: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Everything cached per path belongs to one user: drop it whenever the user changes. */
function resetClientState() {
  resetFileSystemCache();
  clearNodes();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const signedIn = useCallback((session: Session) => {
    resetClientState();
    setScopeRoot(session.root); // before any child renders, so its first request is already mapped
    setState({ status: 'authed', session });
  }, []);

  const signedOut = useCallback((notice?: string) => {
    setScopeRoot('');
    resetClientState();
    setState({ status: 'anon', notice });
  }, []);

  const load = useCallback(() => {
    setState({ status: 'loading' });
    auth.session().then(
      (probe) => {
        if (!probe.authRequired) { setScopeRoot(''); setState({ status: 'open' }); }
        else if (probe.session) signedIn(probe.session);
        else signedOut();
      },
      (e: unknown) => setState({ status: 'error', message: e instanceof DfsError ? e.message : 'Can’t reach the server.' }),
    );
  }, [signedIn, signedOut]);

  useEffect(load, [load]);

  // Any naming-server 401 (token expired or revoked) sends the user back to the sign-in page.
  useEffect(() => {
    setSessionExpiredHandler(() => setState((s) => {
      if (s.status !== 'authed') return s;
      setScopeRoot('');
      resetClientState();
      return { status: 'anon', notice: 'Your session has expired. Please sign in again.' };
    }));
    return () => setSessionExpiredHandler(null);
  }, []);

  // …and so does the token's own expiry time, without waiting for a failed request.
  const expiresAt = state.status === 'authed' ? state.session.expiresAt : null;
  useEffect(() => {
    if (expiresAt === null) return;
    const delay = Math.min(Math.max(0, expiresAt * 1000 - Date.now()), MAX_TIMER_MS);
    const id = window.setTimeout(() => signedOut('Your session has expired. Please sign in again.'), delay);
    return () => window.clearTimeout(id);
  }, [expiresAt, signedOut]);

  const login = useCallback(async (username: string, password: string) => {
    signedIn(await auth.login(username, password));
  }, [signedIn]);

  const register = useCallback(async (username: string, password: string) => {
    signedIn(await auth.register(username, password));
  }, [signedIn]);

  const logout = useCallback(async () => {
    try { await auth.logout(); } catch { /* the cookie also dies with its own expiry */ }
    navigate({ view: 'files', path: '/' });
    signedOut();
  }, [signedOut]);

  const value = useMemo(() => ({ state, login, register, logout, retry: load }), [state, login, register, logout, load]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
