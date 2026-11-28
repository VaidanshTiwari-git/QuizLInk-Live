import { QuizResponseDoc } from '../types/quiz';

export const DEFAULT_LOAD_MORE_STEP = 25;

export interface PaginationWindowInput {
  totalItems: number;
  start: number;
  extraLoaded: number;
  pageSize: number;
  loadMoreStep?: number;
}

export interface PaginationWindow {
  safeStart: number;
  endIdx: number;
  startItem: number;
  endItem: number;
  totalItems: number;
  canPrevious: boolean;
  canNext: boolean;
  canLoadMore: boolean;
  previousStart: number;
  nextStart: number;
  nextExtraLoaded: number;
}

export function computePaginationWindow({
  totalItems,
  start,
  extraLoaded,
  pageSize,
  loadMoreStep = DEFAULT_LOAD_MORE_STEP,
}: PaginationWindowInput): PaginationWindow {
  const safePageSize = Math.max(1, pageSize);
  const safeStep = Math.max(1, loadMoreStep);
  const cleanTotal = Math.max(0, totalItems);

  if (cleanTotal === 0) {
    return {
      safeStart: 0,
      endIdx: 0,
      startItem: 0,
      endItem: 0,
      totalItems: 0,
      canPrevious: false,
      canNext: false,
      canLoadMore: false,
      previousStart: 0,
      nextStart: 0,
      nextExtraLoaded: 0,
    };
  }

  let safeStart = Number.isFinite(start) && start >= 0 ? Math.floor(start) : 0;
  if (safeStart >= cleanTotal) {
    safeStart = Math.max(0, Math.floor((cleanTotal - 1) / safePageSize) * safePageSize);
  }

  const cleanExtra = Number.isFinite(extraLoaded) && extraLoaded > 0 ? Math.floor(extraLoaded) : 0;
  const endIdx = Math.min(cleanTotal, safeStart + safePageSize + cleanExtra);
  const startItem = safeStart + 1;
  const endItem = endIdx;

  const canPrevious = safeStart > 0;
  const canNext = endIdx < cleanTotal;
  const canLoadMore = endIdx < cleanTotal;

  const previousStart = Math.max(0, safeStart - safePageSize);
  const nextStart = endIdx < cleanTotal ? endIdx : safeStart;
  const nextExtraLoaded = Math.min(
    Math.max(0, cleanTotal - safeStart - safePageSize),
    cleanExtra + safeStep
  );

  return {
    safeStart,
    endIdx,
    startItem,
    endItem,
    totalItems: cleanTotal,
    canPrevious,
    canNext,
    canLoadMore,
    previousStart,
    nextStart,
    nextExtraLoaded,
  };
}

export function compareResponsesByScoreOrder(
  a: QuizResponseDoc,
  b: QuizResponseDoc,
  dir: 'asc' | 'desc' = 'desc'
): number {
  const mult = dir === 'asc' ? 1 : -1;
  if (a.score !== b.score) {
    return (a.score - b.score) * mult;
  }
  if (a.percentage !== b.percentage) {
    return (a.percentage - b.percentage) * mult;
  }
  const timeDiff = a.submittedAt.getTime() - b.submittedAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

export function sortResponsesList(
  responses: QuizResponseDoc[],
  sortKey: string,
  sortDir: 'asc' | 'desc'
): QuizResponseDoc[] {
  const list = [...responses];
  list.sort((a, b) => {
    if (sortKey === 'score') {
      return compareResponsesByScoreOrder(a, b, sortDir);
    }

    let valA: string | number = '';
    let valB: string | number = '';

    if (sortKey === 'percentage') {
      valA = a.percentage;
      valB = b.percentage;
    } else if (sortKey === 'rank') {
      valA = a.rank || Number.MAX_SAFE_INTEGER;
      valB = b.rank || Number.MAX_SAFE_INTEGER;
    } else if (sortKey === 'passed') {
      valA = a.passed ? 1 : 0;
      valB = b.passed ? 1 : 0;
    } else if (sortKey === 'durationSeconds') {
      valA = a.durationSeconds;
      valB = b.durationSeconds;
    } else if (sortKey === 'submittedAt') {
      valA = a.submittedAt.getTime();
      valB = b.submittedAt.getTime();
    } else {
      valA = String(a.respondentDetails?.[sortKey] || '').toLowerCase();
      valB = String(b.respondentDetails?.[sortKey] || '').toLowerCase();
    }

    if (valA < valB) return sortDir === 'asc' ? -1 : 1;
    if (valA > valB) return sortDir === 'asc' ? 1 : -1;

    return compareResponsesByScoreOrder(a, b, 'desc');
  });
  return list;
}
