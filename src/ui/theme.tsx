import { useEffect, useState } from 'react';
import { IconButton } from './common';

export type Theme = 'light' | 'dark';
export const THEME_KEY = 'lifequest:theme';

export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

/** Toggles Cozy Light and Midnight Tavern Dark, and persists the choice. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const next = theme === 'light' ? 'dark' : 'light';
  return (
    <IconButton
      icon={theme === 'light' ? 'sun' : 'moon'}
      label={`Switch to ${next === 'dark' ? 'Midnight Tavern dark' : 'Cozy light'} mode`}
      onClick={() => setTheme(next)}
    />
  );
}
