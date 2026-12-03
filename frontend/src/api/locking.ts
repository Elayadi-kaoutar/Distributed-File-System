import { naming } from './naming';

/**
 * Runs `fn` while holding a naming-server lock on `path`.
 *
 * The DFS locking protocol is advisory: the server only serialises clients that
 * lock. So every mutation locks the parent exclusively and every read locks the
 * object shared, then unlocks in `finally`.
 *
 * lock/unlock deliberately ignore AbortSignals: aborting an in-flight /lock could
 * leave the server granting a lock nobody will ever release.
 */
export async function withLock<T>(path: string, exclusive: boolean, fn: () => Promise<T>): Promise<T> {
  await naming.lock(path, exclusive);
  try {
    return await fn();
  } finally {
    try {
      await naming.unlock(path, exclusive);
    } catch {
      /* the original error (if any) is more useful than an unlock failure */
    }
  }
}
