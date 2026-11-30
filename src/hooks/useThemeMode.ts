'use client';

import { useCallback, useEffect, useState } from 'react';

export function useThemeMode() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const saved = window.localStorage.getItem('vixray-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.classList.add(saved);
      if (saved !== 'light') {
        queueMicrotask(() => setTheme(saved));
      }
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.classList.add(next);
      window.localStorage.setItem('vixray-theme', next);
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
