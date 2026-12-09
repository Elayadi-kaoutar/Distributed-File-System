/**
 * Sign-in API. The proxy keeps the user token in an HttpOnly cookie, so nothing
 * here ever sees it: these calls only return who is signed in and until when.
 */
import { post, type RequestOptions } from './http';

export interface Session {
  username: string;
  /** Backend path of the user's home directory (e.g. "/users/ali"). */
  root: string;
  /** Epoch seconds. */
  expiresAt: number;
}

interface SessionWire { username: string; root: string; expires_at: number }
const toSession = (w: SessionWire): Session => ({ username: w.username, root: w.root, expiresAt: w.expires_at });

export type SessionProbe =
  | { authRequired: false }
  | { authRequired: true; session: Session | null };

export const auth = {
  /** Who is signed in? Also tells whether the naming server asks for authentication at all. */
  session: async (o?: RequestOptions): Promise<SessionProbe> => {
    const r = await post<{ authRequired: boolean; authenticated?: boolean } & Partial<SessionWire>>('/dfs/auth/session', {}, o);
    if (!r.authRequired) return { authRequired: false };
    return { authRequired: true, session: r.authenticated ? toSession(r as SessionWire) : null };
  },

  login: async (username: string, password: string): Promise<Session> =>
    toSession(await post<SessionWire>('/dfs/auth/login', { username, password })),

  register: async (username: string, password: string): Promise<Session> =>
    toSession(await post<SessionWire>('/dfs/auth/register', { username, password })),

  logout: () => post<{ success: boolean }>('/dfs/auth/logout', {}),
};

/* Same rules as the backend (naming/AuthService.java), so mistakes show up before the request. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function validateUsername(value: string): string | null {
  if (!value) return 'Choose a username.';
  if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(value)) {
    return 'Use 3–32 characters: lowercase letters, digits, “-” or “_”, starting with a letter or digit.';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (value.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  return null;
}
