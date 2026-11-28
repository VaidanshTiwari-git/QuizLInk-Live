import React from 'react';
import { Loader2 } from 'lucide-react';

export const FullPageSpinner: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6">
    <Loader2
      className="w-7 h-7 animate-spin text-slate-700 dark:text-slate-300"
      aria-hidden="true"
    />
    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{label}</p>
  </div>
);

export const InlineSpinner: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />
);
