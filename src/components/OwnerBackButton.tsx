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
      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] min-w-[44px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Back</span>
    </button>
  );
};
