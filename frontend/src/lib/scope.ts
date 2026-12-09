/**
 * Maps the paths the UI shows to the paths the backend uses.
 *
 * With authentication on, every user owns one subtree ("/users/<name>") and the
 * backend refuses anything outside it. The UI should not know that: it shows
 * and navigates "/" as "All files", and this module adds the prefix just before
 * a request leaves (see api/naming.ts and api/storage.ts). When the backend runs
 * without authentication the root is empty and paths pass through unchanged.
 */
let root = '';

/** Called by the auth context when the session changes ('' = no prefix). */
export function setScopeRoot(value: string): void {
  root = value === '/' ? '' : value.replace(/\/+$/, '');
}

/** "/docs/a.txt" → "/users/ali/docs/a.txt" */
export function toBackend(path: string): string {
  if (!root) return path;
  return path === '/' ? root : root + path;
}
