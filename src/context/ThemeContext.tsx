import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  mode: ThemeMode;
  toggleMode: () => void;
  setMode: (mode: ThemeMode) => void;
  reduceMotion: boolean;
  systemReduceMotion: boolean;
  effectiveReduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
  toggleReduceMotion: () => void;
}

const STORAGE_KEY = 'quizlink_theme_mode';
const REDUCE_MOTION_KEY = 'quizlink_reduce_motion';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemReduceMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage access failures
    }
    return 'light';
  });

  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(REDUCE_MOTION_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [systemReduceMotion, setSystemReduceMotion] = useState<boolean>(getSystemReduceMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setSystemReduceMotion(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  const effectiveReduceMotion = reduceMotion || systemReduceMotion;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', mode);
    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, [mode]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-reduce-motion', effectiveReduceMotion ? 'true' : 'false');
    try {
      localStorage.setItem(REDUCE_MOTION_KEY, String(reduceMotion));
    } catch {
      // Ignore storage errors
    }
  }, [reduceMotion, effectiveReduceMotion]);

  const toggleMode = () => {
    setModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const toggleReduceMotion = () => {
    setReduceMotionState((prev) => !prev);
  };

  return (
    <ThemeContext.Provider
      value={{
        mode,
        toggleMode,
        setMode: setModeState,
        reduceMotion,
        systemReduceMotion,
        effectiveReduceMotion,
        setReduceMotion: setReduceMotionState,
        toggleReduceMotion,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
