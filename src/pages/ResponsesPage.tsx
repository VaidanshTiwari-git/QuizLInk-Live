import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Search,
  Share2,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Navbar } from '../components/Navbar';
import { OwnerBackButton } from '../components/OwnerBackButton';
import { Pagination } from '../components/Pagination';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../firebase/authContext';
import {
  getAllResponseAnswers,
  getQuizBuilderData,
  gradePendingResponsesForQuiz,
  logAuditEvent,
  subscribeQuizResponses,
} from '../firebase/quizService';
import {
  FormFieldDoc,
  QuestionDoc,
  QuizDoc,
  QuizResponseDoc,
  ResponseAnswerDoc,
} from '../types/quiz';
import { buildExportDataset, downloadCsv, downloadXlsx } from '../utils/export';
import { formatDateTime, formatDuration } from '../utils/format';
import {
  computePaginationWindow,
  DEFAULT_LOAD_MORE_STEP,
  sortResponsesList,
} from '../utils/pagination';

const PAGE_SIZE = 25;

export const ResponsesPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const { user, loading: authLoading } = useAuth();
  const { mode } = useTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [quiz, setQuiz] = useState<QuizDoc | null>(null);
  const [questions, setQuestions] = useState<QuestionDoc[]>([]);
  const [formFields, setFormFields] = useState<FormFieldDoc[]>([]);
  const [responses, setResponses] = useState<QuizResponseDoc[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, Record<string, ResponseAnswerDoc>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live update indicator
  const initialCountRef = useRef<number | null>(null);
  const [newResponsesCount, setNewResponsesCount] = useState(0);

  // Derive Search, Filters, Sort, Pagination from URL query parameters
  const searchQuery = searchParams.get('q') || '';
  const minScore = searchParams.get('min') || '';
  const maxScore = searchParams.get('max') || '';
  const dateFrom = searchParams.get('from') || '';
  const dateTo = searchParams.get('to') || '';
  const sortKey = searchParams.get('sort') || 'score';
  const sortDir: 'asc' | 'desc' = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';

  const startParamRaw = searchParams.get('start');
  const legacyPageRaw = searchParams.get('page');
  const parsedStart =
    startParamRaw !== null
      ? Number(startParamRaw)
      : legacyPageRaw !== null
      ? (Number(legacyPageRaw) - 1) * PAGE_SIZE
      : 0;
  const requestedStart = Number.isFinite(parsedStart) && parsedStart >= 0 ? Math.floor(parsedStart) : 0;

  const moreParam = Number(searchParams.get('more') || '0');
  const requestedExtra = Number.isFinite(moreParam) && moreParam > 0 ? Math.floor(moreParam) : 0;

  const fieldFilters = useMemo(() => {
    const map: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      if (key.startsWith('f_') && value) {
        map[key.slice(2)] = value;
      }
    });
    return map;
  }, [searchParams]);

  const [showFilters, setShowFilters] = useState(() => {
    for (const [k, v] of searchParams.entries()) {
      if (v && (k === 'min' || k === 'max' || k === 'from' || k === 'to' || k.startsWith('f_'))) {
        return true;
      }
    }
    return false;
  });

  // Leaderboard & View toggles
  const [anonymizeLeaderboard, setAnonymizeLeaderboard] = useState(false);
  const [exportingType, setExportingType] = useState<'csv' | 'xlsx' | null>(null);

  const updateQueryParams = useCallback(
    (updater: (next: URLSearchParams) => void) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          updater(next);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    if (!quizId) return;

    let unsub: (() => void) | undefined;

    (async () => {
      try {
        const meta = await getQuizBuilderData(quizId);
        if (!meta || meta.quiz.ownerId !== user.uid) {
          setError('Quiz not found or access denied.');
          setLoading(false);
          return;
        }
        setQuiz(meta.quiz);
        setQuestions(meta.questions);
        setFormFields(meta.formFields.filter((f) => f.enabled));

        unsub = subscribeQuizResponses(quizId, (list) => {
          if (initialCountRef.current === null) {
            initialCountRef.current = list.length;
          } else if (list.length > initialCountRef.current) {
            setNewResponsesCount(list.length - initialCountRef.current);
          }
          setResponses(list);
          setLoading(false);

          if (list.some((r) => r.graded === false) || meta.quiz.responseCount !== list.length) {
            gradePendingResponsesForQuiz(quizId)
              .then((didGrade) => {
                if (didGrade) {
                  getAllResponseAnswers(
                    quizId,
                    list.map((r) => r.id)
                  )
                    .then((refetched) => setAnswersMap((prev) => ({ ...prev, ...refetched })))
                    .catch(() => undefined);
                }
              })
              .catch((err) => console.error('Failed to grade pending responses:', err));
          }
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load responses.');
        setLoading(false);
      }
    })();

    return () => {
      if (unsub) unsub();
    };
  }, [quizId, user, authLoading, navigate]);

  // Fetch per-question answers whenever responses list changes for charts & exports
  useEffect(() => {
    if (!quizId || responses.length === 0) return;
    const missingIds = responses.map((r) => r.id).filter((id) => !answersMap[id]);
    if (missingIds.length === 0) return;

    getAllResponseAnswers(quizId, missingIds)
      .then((fetched) => {
        setAnswersMap((prev) => ({ ...prev, ...fetched }));
      })
      .catch((err) => console.error('Failed to load answer breakdown:', err));
  }, [quizId, responses, answersMap]);

  const hasActiveFilters = useMemo(() => {
    return (
      searchQuery.trim() !== '' ||
      minScore !== '' ||
      maxScore !== '' ||
      dateFrom !== '' ||
      dateTo !== '' ||
      Object.values(fieldFilters).some((v) => v.trim() !== '')
    );
  }, [searchQuery, minScore, maxScore, dateFrom, dateTo, fieldFilters]);

  const filteredResponses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minS = minScore !== '' ? Number(minScore) : null;
    const maxS = maxScore !== '' ? Number(maxScore) : null;
    const fromD = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const toD = dateTo ? new Date(`${dateTo}T23:59:59.999`) : null;

    return responses.filter((resp) => {
      if (minS !== null && resp.score < minS) return false;
      if (maxS !== null && resp.score > maxS) return false;
      if (fromD && resp.submittedAt < fromD) return false;
      if (toD && resp.submittedAt > toD) return false;

      for (const [fKey, fVal] of Object.entries(fieldFilters)) {
        const cleanVal = fVal.trim().toLowerCase();
        if (!cleanVal) continue;
        const actual = String(resp.respondentDetails?.[fKey] || '').toLowerCase();
        const fieldDef = formFields.find((f) => f.key === fKey);
        if (fieldDef && (fieldDef.type === 'dropdown' || fieldDef.type === 'yesno')) {
          if (actual !== cleanVal) return false;
        } else if (!actual.includes(cleanVal)) {
          return false;
        }
      }

      if (q) {
        const visibleText = [
          ...Object.values(resp.respondentDetails || {}),
          resp.email,
          String(resp.score),
          `${resp.percentage}%`,
          resp.passed ? 'pass' : 'fail',
          formatDuration(resp.durationSeconds),
          formatDateTime(resp.submittedAt),
        ]
          .join(' ')
          .toLowerCase();
        if (!visibleText.includes(q)) return false;
      }
      return true;
    });
  }, [responses, searchQuery, minScore, maxScore, dateFrom, dateTo, fieldFilters, formFields]);

  const sortedResponses = useMemo(() => {
    return sortResponsesList(filteredResponses, sortKey, sortDir);
  }, [filteredResponses, sortKey, sortDir]);

  const pagination = computePaginationWindow({
    totalItems: sortedResponses.length,
    start: requestedStart,
    extraLoaded: requestedExtra,
    pageSize: PAGE_SIZE,
    loadMoreStep: DEFAULT_LOAD_MORE_STEP,
  });

  const paginatedResponses = sortedResponses.slice(pagination.safeStart, pagination.endIdx);

  // Summary metrics
  const summary = useMemo(() => {
    const total = responses.length;
    if (total === 0) {
      return { total: 0, avgScore: 0, maxScore: 0, passRate: 0, todayCount: 0, maxPossible: 0 };
    }
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let sumScore = 0;
    let highest = -Infinity;
    let passCount = 0;
    let todayCount = 0;
    let maxPossible = responses[0]?.totalPoints || 0;

    for (const r of responses) {
      sumScore += r.score;
      if (r.score > highest) highest = r.score;
      if (r.passed) passCount++;
      if (r.submittedAt >= startOfToday) todayCount++;
      if (r.totalPoints > maxPossible) maxPossible = r.totalPoints;
    }

    return {
      total,
      avgScore: Math.round((sumScore / total) * 100) / 100,
      maxScore: highest,
      passRate: Math.round((passCount / total) * 1000) / 10,
      todayCount,
      maxPossible,
    };
  }, [responses]);

  // Charts Data
  const scoreDistributionData = useMemo(() => {
    const bands = [
      { band: '0–20%', min: 0, max: 20, count: 0 },
      { band: '21–40%', min: 20.0001, max: 40, count: 0 },
      { band: '41–60%', min: 40.0001, max: 60, count: 0 },
      { band: '61–80%', min: 60.0001, max: 80, count: 0 },
      { band: '81–100%', min: 80.0001, max: 100, count: 0 },
    ];
    for (const r of responses) {
      const pct = Math.max(0, Math.min(100, r.percentage));
      for (const b of bands) {
        if (pct >= b.min && pct <= b.max) {
          b.count += 1;
          break;
        }
      }
    }
    return bands.map(({ band, count }) => ({ band, count }));
  }, [responses]);

  const questionAccuracyData = useMemo(() => {
    return questions.map((q, idx) => {
      let correct = 0;
      let total = 0;
      for (const r of responses) {
        const ans = answersMap[r.id]?.[q.id];
        if (ans) {
          total += 1;
          if (ans.isCorrect) correct += 1;
        }
      }
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
      return {
        label: `Q${idx + 1}`,
        accuracy,
        questionText: q.text,
      };
    });
  }, [questions, responses, answersMap]);

  const submissionsOverTimeData = useMemo(() => {
    if (responses.length === 0) return [];
    const timestamps = responses.map((r) => r.submittedAt.getTime());
    const minT = Math.min(...timestamps);
    const maxT = Math.max(...timestamps);
    const useHourly = maxT - minT <= 48 * 3600 * 1000;

    const buckets = new Map<string, { label: string; sortTs: number; count: number }>();
    for (const r of responses) {
      const d = r.submittedAt;
      const bucketDate = useHourly
        ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours())
        : new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const key = bucketDate.toISOString();
      const label = useHourly
        ? bucketDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : bucketDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
      const existing = buckets.get(key);
      if (existing) existing.count += 1;
      else buckets.set(key, { label, sortTs: bucketDate.getTime(), count: 1 });
    }
    return Array.from(buckets.values()).sort((a, b) => a.sortTs - b.sortTs);
  }, [responses]);

  const leaderboard = useMemo(() => {
    return [...responses]
      .sort((a, b) => b.score - a.score || a.durationSeconds - b.durationSeconds)
      .slice(0, 10);
  }, [responses]);

  const handleSort = (key: string) => {
    updateQueryParams((next) => {
      const defaultDirForKey =
        key === 'score' || key === 'percentage' || key === 'submittedAt' ? 'desc' : 'asc';
      const nextDir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : defaultDirForKey;
      if (key === 'score' && nextDir === 'desc') {
        next.delete('sort');
        next.delete('dir');
      } else {
        next.set('sort', key);
        next.set('dir', nextDir);
      }
      next.delete('page');
      next.delete('start');
      next.delete('more');
    });
  };

  const handlePrevious = () => {
    updateQueryParams((next) => {
      next.delete('page');
      next.delete('more');
      if (pagination.previousStart <= 0) next.delete('start');
      else next.set('start', String(pagination.previousStart));
    });
  };

  const handleNext = () => {
    if (!pagination.canNext) return;
    updateQueryParams((next) => {
      next.delete('page');
      next.delete('more');
      next.set('start', String(pagination.nextStart));
    });
  };

  const handleLoadMore = () => {
    if (!pagination.canLoadMore) return;
    updateQueryParams((next) => {
      next.delete('page');
      if (pagination.safeStart <= 0) next.delete('start');
      else next.set('start', String(pagination.safeStart));
      next.set('more', String(pagination.nextExtraLoaded));
    });
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    if (!quiz || !user || exportingType) return;
    setExportingType(format);
    try {
      const targetRows = hasActiveFilters ? sortedResponses : responses;
      const fullAnswers = await getAllResponseAnswers(
        quiz.id,
        targetRows.map((r) => r.id)
      );
      const dataset = buildExportDataset(targetRows, formFields, questions, fullAnswers);
      const baseName = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'quiz'}-responses`;
      if (format === 'csv') {
        downloadCsv(`${baseName}.csv`, dataset);
        await logAuditEvent(
          user.uid,
          'export_csv',
          quiz.id,
          quiz.id,
          `Exported ${targetRows.length} responses to CSV`
        );
      } else {
        downloadXlsx(`${baseName}.xlsx`, dataset);
        await logAuditEvent(
          user.uid,
          'export_xlsx',
          quiz.id,
          quiz.id,
          `Exported ${targetRows.length} responses to XLSX`
        );
      }
    } finally {
      setExportingType(null);
    }
  };

  const renderSortIcon = (key: string) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const isDark = mode === 'dark';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#475569';
  const scoreBarFill = isDark ? '#e2e8f0' : '#0f172a';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#0f172a',
        borderColor: '#334155',
        color: '#f8fafc',
        borderRadius: '0.5rem',
        fontSize: '12px',
      }
    : {
        backgroundColor: '#ffffff',
        borderColor: '#e2e8f0',
        color: '#0f172a',
        borderRadius: '0.5rem',
        fontSize: '12px',
      };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <Navbar />
        <FullPageSpinner label="Loading responses..." />
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <Navbar />
        <div className="max-w-lg mx-auto p-6 mt-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-4">
          <p className="text-sm text-red-700 dark:text-red-400">{error || 'Quiz not found'}</p>
          <div className="flex justify-center">
            <OwnerBackButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <OwnerBackButton />
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
              {quiz.title} — Responses
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={responses.length === 0 || exportingType !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {exportingType === 'csv' ? <InlineSpinner /> : <Download className="w-3.5 h-3.5" />}
              Export CSV {hasActiveFilters ? '(Filtered)' : ''}
            </button>
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              disabled={responses.length === 0 || exportingType !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {exportingType === 'xlsx' ? (
                <InlineSpinner />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              Export Excel (.xlsx) {hasActiveFilters ? '(Filtered)' : ''}
            </button>
            <Link
              to={`/quiz/${quiz.id}/share`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share Quiz
            </Link>
          </div>
        </div>

        {/* Live New Responses Indicator */}
        {newResponsesCount > 0 && (
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
            <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
              {newResponsesCount} new {newResponsesCount === 1 ? 'response' : 'responses'} received
              live.
            </p>
            <button
              type="button"
              onClick={() => {
                initialCountRef.current = responses.length;
                setNewResponsesCount(0);
              }}
              className="text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Responses
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.total}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Score</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.avgScore}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                {' '}
                / {summary.maxPossible}
              </span>
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Highest Score</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.maxScore}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                {' '}
                / {summary.maxPossible}
              </span>
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pass Rate (&ge;{quiz.passPercent}%)
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.passRate}%
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1 col-span-2 lg:col-span-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Responses Today
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.todayCount}
            </p>
          </div>
        </section>

        {responses.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              No responses yet. Share your link to start collecting.
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Submissions appear here automatically in real time as students complete the quiz.
            </p>
            <Link
              to={`/quiz/${quiz.id}/share`}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white"
            >
              <Share2 className="w-4 h-4" />
              Open Share Page
            </Link>
          </div>
        ) : (
          <>
            {/* Charts Grid */}
            <section className="grid lg:grid-cols-3 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Score Distribution
                </h2>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scoreDistributionData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="band" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="count"
                        name="Students"
                        fill={scoreBarFill}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Per-Question Accuracy (%)
                </h2>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={questionAccuracyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: tickColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="accuracy"
                        name="Correct %"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Submissions Over Time
                </h2>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={submissionsOverTimeData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line
                        type="monotone"
                        dataKey="count"
                        name="Submissions"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            {/* Leaderboard (Top 10) */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Leaderboard (Top 10)
                  </h2>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={anonymizeLeaderboard}
                    onChange={(e) => setAnonymizeLeaderboard(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                  />
                  Anonymize names
                </label>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {leaderboard.map((item, idx) => {
                  const displayName = anonymizeLeaderboard
                    ? `Student ${idx + 1}`
                    : item.respondentDetails?.full_name || item.email;
                  return (
                    <Link
                      key={item.id}
                      to={`/quiz/${quiz.id}/responses/${item.id}`}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          #{idx + 1}
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {displayName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          {item.score}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {item.percentage}%
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* Search, Filters & Table */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateQueryParams((next) => {
                          if (val) next.set('q', val);
                          else next.delete('q');
                          next.delete('page');
                          next.delete('start');
                          next.delete('more');
                        });
                      }}
                      placeholder="Search responses across all columns..."
                      aria-label="Search responses"
                      className="w-full pl-9 pr-3.5 py-2 min-h-[40px] text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowFilters((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium border rounded-lg transition-colors ${
                        showFilters || hasActiveFilters
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Filter className="w-3.5 h-3.5" />
                      Filters
                    </button>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          updateQueryParams((next) => {
                            next.delete('q');
                            next.delete('min');
                            next.delete('max');
                            next.delete('from');
                            next.delete('to');
                            next.delete('page');
                            next.delete('start');
                            next.delete('more');
                            Array.from(next.keys())
                              .filter((k) => k.startsWith('f_'))
                              .forEach((k) => next.delete(k));
                          });
                        }}
                        className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-2"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>

                {showFilters && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {formFields.map((f) => (
                      <div key={f.id}>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {f.label}
                        </label>
                        {f.type === 'dropdown' || f.type === 'yesno' ? (
                          <select
                            value={fieldFilters[f.key] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateQueryParams((next) => {
                                if (val) next.set(`f_${f.key}`, val);
                                else next.delete(`f_${f.key}`);
                                next.delete('page');
                                next.delete('start');
                                next.delete('more');
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                          >
                            <option value="">All</option>
                            {(f.type === 'yesno' ? ['Yes', 'No'] : f.options).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={fieldFilters[f.key] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateQueryParams((next) => {
                                if (val) next.set(`f_${f.key}`, val);
                                else next.delete(`f_${f.key}`);
                                next.delete('page');
                                next.delete('start');
                                next.delete('more');
                              });
                            }}
                            placeholder={`Filter ${f.label}...`}
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                          />
                        )}
                      </div>
                    ))}

                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Min Score
                      </label>
                      <input
                        type="number"
                        value={minScore}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateQueryParams((next) => {
                            if (val) next.set('min', val);
                            else next.delete('min');
                            next.delete('page');
                            next.delete('start');
                            next.delete('more');
                          });
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Max Score
                      </label>
                      <input
                        type="number"
                        value={maxScore}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateQueryParams((next) => {
                            if (val) next.set('max', val);
                            else next.delete('max');
                            next.delete('page');
                            next.delete('start');
                            next.delete('more');
                          });
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Submitted From
                      </label>
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateQueryParams((next) => {
                            if (val) next.set('from', val);
                            else next.delete('from');
                            next.delete('page');
                            next.delete('start');
                            next.delete('more');
                          });
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Submitted To
                      </label>
                      <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateQueryParams((next) => {
                            if (val) next.set('to', val);
                            else next.delete('to');
                            next.delete('page');
                            next.delete('start');
                            next.delete('more');
                          });
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {formFields.map((f) => (
                        <th key={f.id} className="px-4 py-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort(f.key)}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            {f.label}
                            {renderSortIcon(f.key)}
                          </button>
                        </th>
                      ))}
                      <th className="px-4 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('score')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Score
                          {renderSortIcon('score')}
                        </button>
                      </th>
                      <th className="px-4 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('percentage')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          %
                          {renderSortIcon('percentage')}
                        </button>
                      </th>
                      <th className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSort('passed')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Result
                          {renderSortIcon('passed')}
                        </button>
                      </th>
                      <th className="px-4 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('durationSeconds')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Duration
                          {renderSortIcon('durationSeconds')}
                        </button>
                      </th>
                      <th className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSort('submittedAt')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Submitted
                          {renderSortIcon('submittedAt')}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {paginatedResponses.length === 0 ? (
                      <tr>
                        <td
                          colSpan={formFields.length + 5}
                          className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                        >
                          No responses match your current search or filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedResponses.map((resp) => (
                        <tr
                          key={resp.id}
                          onClick={() => navigate(`/quiz/${quiz.id}/responses/${resp.id}`)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          {formFields.map((f) => (
                            <td
                              key={f.id}
                              className="px-4 py-3 text-slate-800 dark:text-slate-200 whitespace-nowrap"
                            >
                              {resp.respondentDetails?.[f.key] || '—'}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            {resp.score} / {resp.totalPoints}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {resp.percentage}%
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {resp.passed ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Pass
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                                <XCircle className="w-3.5 h-3.5" />
                                Fail
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatDuration(resp.durationSeconds)}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap text-xs">
                            {formatDateTime(resp.submittedAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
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
            </section>
          </>
        )}
      </main>
    </div>
  );
};
