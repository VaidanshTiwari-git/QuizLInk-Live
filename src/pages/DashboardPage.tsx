import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart2,
  CheckCircle2,
  Copy,
  Edit3,
  FileText,
  PauseCircle,
  Plus,
  Share2,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { Navbar } from '../components/Navbar';
import { Pagination } from '../components/Pagination';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useAuth } from '../firebase/authContext';
import {
  createNewQuiz,
  deleteQuizCompletely,
  duplicateQuiz,
  gradePendingResponsesForQuiz,
  subscribeOwnerQuizzes,
} from '../firebase/quizService';
import { QuizDoc, QuizStatus } from '../types/quiz';
import { formatDateTime } from '../utils/format';
import { computePaginationWindow, DEFAULT_LOAD_MORE_STEP } from '../utils/pagination';

const QUIZZES_PAGE_SIZE = 10;

function StatusLabel({ status }: { status: QuizStatus }) {
  switch (status) {
    case 'published':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Published
        </span>
      );
    case 'paused':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
          Paused
        </span>
      );
    case 'closed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          Closed
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          Draft
        </span>
      );
  }
}

export const DashboardPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [quizzes, setQuizzes] = useState<QuizDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [quizToDelete, setQuizToDelete] = useState<QuizDoc | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startParamRaw = searchParams.get('start');
  const legacyPageRaw = searchParams.get('page');
  const parsedStart =
    startParamRaw !== null
      ? Number(startParamRaw)
      : legacyPageRaw !== null
      ? (Number(legacyPageRaw) - 1) * QUIZZES_PAGE_SIZE
      : 0;
  const requestedStart = Number.isFinite(parsedStart) && parsedStart >= 0 ? Math.floor(parsedStart) : 0;

  const moreParam = Number(searchParams.get('more') || '0');
  const requestedExtra = Number.isFinite(moreParam) && moreParam > 0 ? Math.floor(moreParam) : 0;

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }

    const unsub = subscribeOwnerQuizzes(user.uid, (list) => {
      setQuizzes(list);
      setLoading(false);
      for (const q of list) {
        if (q.status !== 'draft') {
          gradePendingResponsesForQuiz(q.id).catch(() => undefined);
        }
      }
    });
    return () => unsub();
  }, [user, authLoading, navigate]);

  const pagination = computePaginationWindow({
    totalItems: quizzes.length,
    start: requestedStart,
    extraLoaded: requestedExtra,
    pageSize: QUIZZES_PAGE_SIZE,
    loadMoreStep: DEFAULT_LOAD_MORE_STEP,
  });

  const paginatedQuizzes = quizzes.slice(pagination.safeStart, pagination.endIdx);

  const handlePrevious = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('page');
    next.delete('more');
    if (pagination.previousStart <= 0) next.delete('start');
    else next.set('start', String(pagination.previousStart));
    setSearchParams(next, { replace: true });
  };

  const handleNext = () => {
    if (!pagination.canNext) return;
    const next = new URLSearchParams(searchParams);
    next.delete('page');
    next.delete('more');
    next.set('start', String(pagination.nextStart));
    setSearchParams(next, { replace: true });
  };

  const handleLoadMore = () => {
    if (!pagination.canLoadMore) return;
    const next = new URLSearchParams(searchParams);
    next.delete('page');
    if (pagination.safeStart <= 0) next.delete('start');
    else next.set('start', String(pagination.safeStart));
    next.set('more', String(pagination.nextExtraLoaded));
    setSearchParams(next, { replace: true });
  };

  const handleCreateQuiz = async () => {
    if (!user || creating) return;
    setCreating(true);
    setError(null);
    try {
      const quizId = await createNewQuiz(user.uid);
      navigate(`/quiz/${quizId}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create quiz.');
      setCreating(false);
    }
  };

  const handleDuplicate = async (quizId: string) => {
    if (!user || duplicatingId) return;
    setDuplicatingId(quizId);
    setError(null);
    try {
      await duplicateQuiz(quizId, user.uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to duplicate quiz.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !quizToDelete) return;
    await deleteQuizCompletely(quizToDelete, user.uid);
    setQuizToDelete(null);
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground />
        <Navbar />
        <FullPageSpinner label="Loading your quizzes..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 transition-colors">
      <PainterlyBackground />
      <Navbar />

      <main className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display heading-fluid font-bold text-slate-900 dark:text-white">
              Your Quizzes
            </h1>
            <p className="text-base sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              Build assessments, manage share links, and inspect live student responses.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateQuiz}
            disabled={creating}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {creating ? <InlineSpinner /> : <Plus className="w-4 h-4" />}
            Create new quiz
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 wrap-anywhere"
          >
            {error}
          </div>
        )}

        {quizzes.length === 0 ? (
          <div className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl p-6 sm:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                No quizzes created yet
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Create your first quiz to configure questions, respondent fields, and a shareable QR
                link.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateQuiz}
              disabled={creating}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors"
            >
              {creating ? <InlineSpinner /> : <Plus className="w-4 h-4" />}
              Create new quiz
            </button>
          </div>
        ) : (
          <div className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl overflow-hidden">
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {paginatedQuizzes.map((quiz) => (
                <div
                  key={quiz.id}
                  className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/60 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link
                        to={`/quiz/${quiz.id}/edit`}
                        className="text-base font-semibold text-slate-900 dark:text-white hover:underline wrap-anywhere"
                      >
                        {quiz.title}
                      </Link>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <StatusLabel status={quiz.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                        {quiz.responseCount} {quiz.responseCount === 1 ? 'response' : 'responses'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Updated {formatDateTime(quiz.updatedAt)}</span>
                      {quiz.slug && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-600 dark:text-slate-300 wrap-anywhere">
                            /q/{quiz.slug}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0">
                    <Link
                      to={`/quiz/${quiz.id}/edit`}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </Link>
                    <Link
                      to={`/quiz/${quiz.id}/responses`}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <BarChart2 className="w-3.5 h-3.5" />
                      Responses
                    </Link>
                    <Link
                      to={`/quiz/${quiz.id}/share`}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(quiz.id)}
                      disabled={duplicatingId === quiz.id}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      {duplicatingId === quiz.id ? (
                        <InlineSpinner className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuizToDelete(quiz)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <Pagination
              startItem={pagination.startItem}
              endItem={pagination.endItem}
              totalItems={pagination.totalItems}
              canPrevious={pagination.canPrevious}
              canNext={pagination.canNext}
              canLoadMore={pagination.canLoadMore}
              onPrevious={handlePrevious}
              onNext={handleNext}
              onLoadMore={handleLoadMore}
              loadMoreStep={DEFAULT_LOAD_MORE_STEP}
            />
          </div>
        )}
      </main>

      <ConfirmDeleteModal
        isOpen={Boolean(quizToDelete)}
        title="Delete quiz and all responses?"
        description="This permanently deletes the quiz, all questions, answer keys, and every collected student response. This action cannot be undone."
        requireTypedTitle={quizToDelete?.title}
        confirmLabel="Delete quiz"
        onCancel={() => setQuizToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
