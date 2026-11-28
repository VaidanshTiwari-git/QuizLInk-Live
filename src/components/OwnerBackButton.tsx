import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useOwnerNavigation } from '../context/OwnerNavigationContext';

export const OwnerBackButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { goBack } = useOwnerNavigation();

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Back to last page"
      title="Back to last page"
      className={`ql-btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] min-w-[44px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-700/90 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0 ${className}`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Back</span>
    </button>
  );
};
