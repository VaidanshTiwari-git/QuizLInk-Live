import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { ThemeMode, useTheme } from '../context/ThemeContext';

interface ThemeModeSwitcherProps {
  size?: 'sm' | 'md';
  className?: string;
}

const OPTIONS: { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];

export const ThemeModeSwitcher: React.FC<ThemeModeSwitcherProps> = ({
  size = 'md',
  className = '',
}) => {
  const { mode, setMode } = useTheme();

  const isCompact = size === 'sm';

  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      className={`ql-theme-switcher inline-grid grid-cols-2 gap-1 p-1 rounded-xl border ${
        isCompact ? 'text-xs' : 'text-xs sm:text-sm'
      } ${className}`}
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = mode === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setMode(option.id)}
            className={`ql-theme-pill inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              isCompact ? 'px-2.5 py-1.5 min-h-[36px]' : 'px-3 py-2 min-h-[40px]'
            } ${active ? 'ql-theme-pill-active' : 'ql-theme-pill-idle'}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
};
