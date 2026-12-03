import { useCallback, useState } from 'react';

/** useState backed by localStorage (failures, e.g. private mode, are ignored). */
export function usePersistedState<T extends string>(key: string, initial: T, allowed?: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key) as T | null;
      if (stored && (!allowed || allowed.includes(stored))) return stored;
    } catch { /* ignore */ }
    return initial;
  });
  const set = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(key, next); } catch { /* ignore */ }
  }, [key]);
  return [value, set] as const;
}
