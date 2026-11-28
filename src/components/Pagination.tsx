import React from 'react';
import { DEFAULT_LOAD_MORE_STEP } from '../utils/pagination';

interface PaginationProps {
  startItem: number;
  endItem: number;
  totalItems: number;
  canPrevious: boolean;
  canNext: boolean;
  canLoadMore: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onLoadMore: () => void;
  loadMoreStep?: number;
}

export const Pagination: React.FC<PaginationProps> = ({
  startItem,
  endItem,
  totalItems,
  canPrevious,
  canNext,
  canLoadMore,
  onPrevious,
  onNext,
  onLoadMore,
  loadMoreStep = DEFAULT_LOAD_MORE_STEP,
}) => {
  const remaining = Math.max(0, totalItems - endItem);
  const nextBatchSize = Math.min(loadMoreStep, remaining);

  const btnBase =
    'px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-xl border transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed';
  const btnDefault =
    'bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 shadow-xs';
  const btnLoadMore =
    'ql-btn-primary border-transparent font-semibold';

  return (
    <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
      <div className="tabular-nums">
        {totalItems === 0 ? (
          <span>Showing 0 of 0</span>
        ) : (
          <span>
            Showing {startItem}–{endItem} of {totalItems}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onPrevious}
          disabled={!canPrevious}
          className={`${btnBase} ${btnDefault}`}
        >
          Previous
        </button>

        {canLoadMore && (
          <button
            type="button"
            onClick={onLoadMore}
            className={`${btnBase} ${btnLoadMore}`}
            title={`Load ${nextBatchSize} more`}
          >
            Load more
          </button>
        )}

        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className={`${btnBase} ${btnDefault}`}
        >
          Next
        </button>
      </div>
    </div>
  );
};

