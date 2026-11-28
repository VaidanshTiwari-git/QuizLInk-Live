import React from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import { ThemeMode, useTheme } from '../context/ThemeContext';
import { ColorWheelPicker } from './ColorWheelPicker';

interface ThemeModeSwitcherProps {
  size?: 'sm' | 'md';
  className?: string;
}

const MODE_ORDER: ThemeMode[] = ['light', 'dark', 'custom', 'gradient'];

const MODE_LABELS: Record<ThemeMode, string> = {
  light: 'Light',
  dark: 'Dark',
  custom: 'Custom',
  gradient: 'Gradient',
};

export const ThemeModeSwitcher: React.FC<ThemeModeSwitcherProps> = ({
  size = 'md',
  className = '',
}) => {
  const { mode, customColor, setMode, setCustomColor } = useTheme();
  const isCompact = size === 'sm';

  return (
    <div className={`space-y-3 ${className}`}>
      <div
        role="radiogroup"
        aria-label="Theme mode"
        className={`ql-theme-switcher grid grid-cols-2 gap-1 p-1 rounded-xl border w-full ${
          isCompact ? 'text-xs' : 'text-xs sm:text-sm'
        }`}
      >
        {MODE_ORDER.map((optionId) => {
          const active = mode === optionId;
          return (
            <button
              key={optionId}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMode(optionId)}
              className={`ql-theme-pill inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                isCompact ? 'px-2.5 py-1.5 min-h-[38px]' : 'px-3 py-2 min-h-[40px]'
              } ${active ? 'ql-theme-pill-active' : 'ql-theme-pill-idle'}`}
            >
              {optionId === 'light' && <Sun className="w-3.5 h-3.5 shrink-0" />}
              {optionId === 'dark' && <Moon className="w-3.5 h-3.5 shrink-0" />}
              {optionId === 'custom' && (
                <span
                  aria-hidden="true"
                  className="w-3.5 h-3.5 rounded-full border border-slate-400/70 dark:border-white/50 shrink-0 shadow-2xs"
                  style={{ backgroundColor: customColor }}
                />
              )}
              {optionId === 'gradient' && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
              <span>{MODE_LABELS[optionId]}</span>
            </button>
          );
        })}
      </div>

      {mode === 'custom' && (
        <div className="pt-1 flex justify-center">
          <ColorWheelPicker value={customColor} onChange={setCustomColor} size={160} />
        </div>
      )}
    </div>
  );
};
