import React, { createContext, useContext, useEffect, useState } from 'react';
import { isCustomColorDark, normalizeHexColor } from '../utils/customThemeColor';

export type ThemeMode = 'light' | 'dark' | 'custom' | 'gradient';

interface ThemeContextValue {
  mode: ThemeMode;
  customColor: string;
  isDarkSurface: boolean;
  toggleMode: () => void;
  setMode: (mode: ThemeMode) => void;
  setCustomColor: (hex: string) => void;
  reduceMotion: boolean;
  systemReduceMotion: boolean;
  effectiveReduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
  toggleReduceMotion: () => void;
}

const STORAGE_KEY = 'quizlink_theme_mode';
const CUSTOM_COLOR_KEY = 'quizlink_custom_theme_color';
const REDUCE_MOTION_KEY = 'quizlink_reduce_motion';
const DEFAULT_CUSTOM_COLOR = '#3b82f6';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemReduceMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isValidThemeMode(val: string | null): val is ThemeMode {
  return val === 'light' || val === 'dark' || val === 'custom' || val === 'gradient';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (isValidThemeMode(saved)) return saved;
    } catch {
      // Ignore storage access failures
    }
    return 'light';
  });

  const [customColor, setCustomColorState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_COLOR_KEY);
      if (saved) return normalizeHexColor(saved, DEFAULT_CUSTOM_COLOR);
    } catch {
      // Ignore storage access failures
    }
    return DEFAULT_CUSTOM_COLOR;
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
  const isDarkSurface = mode === 'dark' || (mode === 'custom' && isCustomColorDark(customColor));

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', mode);
    if (isDarkSurface) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, [mode, isDarkSurface]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_COLOR_KEY, normalizeHexColor(customColor, DEFAULT_CUSTOM_COLOR));
    } catch {
      // Ignore storage errors
    }
  }, [customColor]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-reduce-motion', effectiveReduceMotion ? 'true' : 'false');
    try {
      localStorage.setItem(REDUCE_MOTION_KEY, String(reduceMotion));
    } catch {
      // Ignore storage errors
    }
  }, [reduceMotion, effectiveReduceMotion]);

  const setCustomColor = (hex: string) => {
    setCustomColorState(normalizeHexColor(hex, DEFAULT_CUSTOM_COLOR));
  };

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
        customColor,
        isDarkSurface,
        toggleMode,
        setMode: setModeState,
        setCustomColor,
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
