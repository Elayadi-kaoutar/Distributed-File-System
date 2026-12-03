import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
const KEY = 'dfs.theme';

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

function apply(pref: ThemePreference) {
  document.documentElement.classList.toggle('dark', pref === 'dark' || (pref === 'system' && systemDark()));
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try { return (localStorage.getItem(KEY) as ThemePreference) || 'system'; } catch { return 'system'; }
  });

  useEffect(() => {
    apply(preference);
    if (preference !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  const update = useCallback((next: ThemePreference) => {
    setPreference(next);
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  }, []);

  return { preference, setPreference: update };
}
