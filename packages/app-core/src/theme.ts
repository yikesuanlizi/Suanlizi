import { useEffect, useState } from 'react';

/** 与端无关的主题模式取值。两端 RunConfig['themeMode'] 均为 'light' | 'dark' | 'system'。 */
export type ThemeMode = 'light' | 'dark' | 'system';

export function resolveThemeShortcutMode(current: ThemeMode): 'light' | 'dark' {
  if (current === 'dark') return 'dark';
  if (current === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

export function nextThemeMode<T extends ThemeMode>(current: T): T {
  return (resolveThemeShortcutMode(current) === 'dark' ? 'light' : 'dark') as T;
}

export function useSystemTheme(): 'light' | 'dark' {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  ));

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const update = (): void => setTheme(media.matches ? 'dark' : 'light');
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return theme;
}