import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

export function applyThemeToDocument(preference: ThemePreference): void {
  const root = document.documentElement;
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = preference === 'dark' || (preference === 'system' && prefersDark);
  root.classList.toggle('dark', shouldBeDark);
}

export function useTheme(initialPreference: ThemePreference = 'light') {
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);

  useEffect(() => {
    setPreferenceState(initialPreference);
    applyThemeToDocument(initialPreference);
  }, [initialPreference]);

  useEffect(() => {
    if (preference !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeToDocument('system');
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    applyThemeToDocument(next);
  }, []);

  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  return { preference, setPreference, isDark };
}
