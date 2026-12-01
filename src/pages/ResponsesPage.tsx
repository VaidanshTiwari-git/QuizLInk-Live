import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  CheckCircle2,
  Download,
  FileArchive,
  FileSpreadsheet,
  Filter,
  MessageSquare,
  MoreVertical,
  RefreshCw,
  Search,
  Share2,
  Star,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { Navbar } from '../components/Navbar';
import { OwnerBackButton } from '../components/OwnerBackButton';
import { Pagination } from '../components/Pagination';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../firebase/authContext';
import {
  deleteAllResponsesForEmail,
  deleteSingleResponse,
  generateCertificatesForQuiz,
  getAllResponseAnswers,
  getQuizBuilderData,
  gradePendingResponsesForQuiz,
  logAuditEvent,
  setQuizCertificatesReleased,
  subscribeQuizFeedback,
  subscribeQuizResponses,
} from '../firebase/quizService';
import {
  FeedbackQuestionDoc,
  FeedbackSubmissionDoc,
  FormFieldDoc,
  QuestionDoc,
  QuizDoc,
  QuizResponseDoc,
  ResponseAnswerDoc,
} from '../types/quiz';
import {
  buildCertificatePdfBytes,
  extractStudentCertificateName,
  formatCertificateDate,
  generateCertificateId,
  ResolvedResponseCertificatePlan,
  resolveResponseCertificatePlan,
} from '../utils/certificate';
import {
  buildExportDataset,
  buildFeedbackExportDataset,
  downloadCsv,
  downloadXlsx,
} from '../utils/export';
import { formatDateTime, formatDuration } from '../utils/format';
import {
  computePaginationWindow,
  DEFAULT_LOAD_MORE_STEP,
  sortResponsesList,
} from '../utils/pagination';
import { createZipBlob, triggerBlobDownload, ZipFileEntry } from '../utils/zip';

const PAGE_SIZE = 25;

export const ResponsesPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const { user, loading: authLoading } = useAuth();
  const { isDarkSurface } = useTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [quiz, setQuiz] = useState<QuizDoc | null>(null);
  const [questions, setQuestions] = useState<QuestionDoc[]>([]);
  const [formFields, setFormFields] = useState<FormFieldDoc[]>([]);
  const [feedbackQuestions, setFeedbackQuestions] = useState<FeedbackQuestionDoc[]>([]);
  const [feedbackSubmissions, setFeedbackSubmissions] = useState<FeedbackSubmissionDoc[]>([]);
  const [responses, setResponses] = useState<QuizResponseDoc[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, Record<string, ResponseAnswerDoc>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeView = searchParams.get('view') === 'feedback' ? 'feedback' : 'responses';

  // Live update indicator
  const initialCountRef = useRef<number | null>(null);
  const fetchedAnswerIdsRef = useRef<Set<string>>(new Set());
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
  const [exportingType, setExportingType] = useState<'csv' | 'xlsx' | 'feedback_csv' | null>(null);
  const [generatingCerts, setGeneratingCerts] = useState(false);
  const [togglingRelease, setTogglingRelease] = useState(false);
  const [zipExporting, setZipExporting] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const [certBanner, setCertBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [summaryFilter, setSummaryFilter] = useState<
    'all' | 'total' | 'average' | 'highest' | 'passRate' | 'today'
  >('all');
  const [responseToDelete, setResponseToDelete] = useState<QuizResponseDoc | null>(null);
  const [deleteAllForUser, setDeleteAllForUser] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [headerMenuOpen]);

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

    let unsubResponses: (() => void) | undefined;
    let unsubFeedback: (() => void) | undefined;

    (async () => {
      try {
        const meta = await getQuizBuilderData(quizId);
        if (!meta || meta.quiz.ownerId !== user.uid) {
          setError('Quiz not found or access denied.');
          setLoading(false);
          return;
        }
        setQuiz(meta.quiz);
        setAnonymizeLeaderboard(Boolean(meta.quiz.anonymizeLeaderboard));
        setQuestions(meta.questions);
        setFormFields(meta.formFields.filter((f) => f.enabled));
        setFeedbackQuestions(meta.feedbackQuestions || []);

        unsubResponses = subscribeQuizResponses(quizId, (list) => {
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

        unsubFeedback = subscribeQuizFeedback(quizId, (fbList) => {
          setFeedbackSubmissions(fbList);
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load responses.');
        setLoading(false);
      }
    })();

    return () => {
      if (unsubResponses) unsubResponses();
      if (unsubFeedback) unsubFeedback();
    };
  }, [quizId, user, authLoading, navigate]);

  // Fetch per-question answers whenever responses list changes for charts & exports
  useEffect(() => {
    if (!quizId || responses.length === 0) return;
    const missingIds = responses
      .map((r) => r.id)
      .filter((id) => !fetchedAnswerIdsRef.current.has(id));
    if (missingIds.length === 0) return;

    missingIds.forEach((id) => fetchedAnswerIdsRef.current.add(id));

    getAllResponseAnswers(quizId, missingIds)
      .then((fetched) => {
        setAnswersMap((prev) => ({ ...prev, ...fetched }));
      })
      .catch((err) => {
        missingIds.forEach((id) => fetchedAnswerIdsRef.current.delete(id));
        console.error('Failed to load answer breakdown:', err);
      });
  }, [quizId, responses]);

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

  const passFailData = useMemo(() => {
    let pass = 0;
    let fail = 0;
    for (const r of responses) {
      if (r.passed) pass += 1;
      else fail += 1;
    }
    return [
      { name: 'Pass', count: pass, fill: '#10b981' },
      { name: 'Fail', count: fail, fill: '#ef4444' },
    ];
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

  const resolvedCertsByRespId = useMemo(() => {
    const map: Record<string, ResolvedResponseCertificatePlan> = {};
    if (!quiz) return map;
    for (const r of responses) {
      map[r.id] = resolveResponseCertificatePlan(
        quiz,
        {
          score: r.score,
          totalPoints: r.totalPoints,
          percentage: r.percentage,
          passed: Boolean(r.passed),
          rank: r.rank || 1,
          respondentDetails: r.respondentDetails,
          email: r.email,
          certificateTypeId: r.certificateTypeId,
          pendingGrading: r.graded === false,
        },
        formFields
      );
    }
    return map;
  }, [quiz, responses, formFields]);

  const certSummary = useMemo(() => {
    const byTypeName: Record<string, number> = {};
    let eligibleCount = 0;
    for (const r of responses) {
      const plan = resolvedCertsByRespId[r.id];
      if (plan?.eligible) {
        eligibleCount += 1;
        const label = plan.typeName || 'Certificate';
        byTypeName[label] = (byTypeName[label] || 0) + 1;
      }
    }
    return {
      eligibleCount,
      breakdown: Object.entries(byTypeName),
    };
  }, [responses, resolvedCertsByRespId]);

  const hasTopNRules = Boolean(
    quiz?.certificateTypes?.some((t) => t.rule.kind === 'top_n')
  );
  const effectiveCertificatesReleased = Boolean(
    quiz?.certificatesReleased === true ||
      (!hasTopNRules && quiz?.certificatesReleased !== false)
  );

  const handleGenerateCertificates = async () => {
    if (!quiz || generatingCerts) return;
    setGeneratingCerts(true);
    setCertBanner(null);
    try {
      const res = await generateCertificatesForQuiz(quiz.id);
      const types = quiz.certificateTypes || [];
      const typeParts = Object.entries(res.countsByType).map(([typeId, count]) => {
        const name = types.find((t) => t.id === typeId)?.name || typeId;
        return `${count} ${name}`;
      });
      setCertBanner({
        type: 'success',
        message:
          res.eligibleCount === 0
            ? `Graded ${res.total} responses. No students matched the current certificate rules.`
            : typeParts.length > 0
            ? `Issued ${res.eligibleCount} certificates across ${res.total} graded responses (${typeParts.join(', ')}).`
            : `Issued ${res.eligibleCount} certificates across ${res.total} graded responses.`,
      });
    } catch (err) {
      setCertBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to generate certificates.',
      });
    } finally {
      setGeneratingCerts(false);
    }
  };

  const handleToggleCertificatesReleased = async () => {
    if (!quiz || togglingRelease) return;
    const nextReleased = !effectiveCertificatesReleased;
    setTogglingRelease(true);
    setCertBanner(null);
    try {
      await setQuizCertificatesReleased(quiz.id, nextReleased);
      setQuiz((prev) => (prev ? { ...prev, certificatesReleased: nextReleased } : prev));
      setCertBanner({
        type: 'info',
        message: nextReleased
          ? 'Certificates released. Qualifying students can now download their PDF from the result screen.'
          : 'Certificate downloads paused for students until you turn Release certificates back on.',
      });
    } catch (err) {
      setCertBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not update release status.',
      });
    } finally {
      setTogglingRelease(false);
    }
  };

  const handleDownloadAllCertificatesZip = async () => {
    if (!quiz || zipExporting) return;
    const targetRows = hasActiveFilters ? sortedResponses : responses;
    const eligibleRows = targetRows.filter((r) => resolvedCertsByRespId[r.id]?.eligible);
    if (eligibleRows.length === 0) {
      setCertBanner({
        type: 'info',
        message: 'No eligible certificates match the current list.',
      });
      return;
    }

    setZipExporting(true);
    setZipProgress({ done: 0, total: eligibleRows.length });
    setCertBanner(null);
    const skippedSet = new Set<string>();

    try {
      const entries: ZipFileEntry[] = [];
      for (let i = 0; i < eligibleRows.length; i += 1) {
        const resp = eligibleRows[i];
        const plan = resolvedCertsByRespId[resp.id];
        if (!plan || !plan.eligible) continue;

        const studentName = extractStudentCertificateName(
          resp.respondentDetails,
          resp.email,
          formFields
        );
        const certId = generateCertificateId(quiz.id, resp.id);
        const { pdfBytes, skippedExternalImages } = await buildCertificatePdfBytes(
          plan.design,
          {
            studentName,
            quizTitle: quiz.title,
            scoreText: `${resp.score} / ${resp.totalPoints}`,
            percentText: `${resp.percentage}%`,
            rankText: `#${resp.rank || 1}`,
            dateText: formatCertificateDate(resp.submittedAt),
            certificateId: certId,
            organiserName: plan.design.organiserName,
          },
          {
            templateUrl: plan.templateUrl,
            namePos: plan.namePos,
            elements: plan.elements,
          }
        );

        skippedExternalImages.forEach((s) => skippedSet.add(s));
        const safeStudent =
          studentName
            .toLowerCase()
            .replace(/[^a-z0-9-_]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'student';
        const safeType =
          (plan.typeName || 'certificate')
            .toLowerCase()
            .replace(/[^a-z0-9-_]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'certificate';
        entries.push({
          name: `${String(resp.rank || i + 1).padStart(3, '0')}-${safeStudent}-${safeType}-${certId}.pdf`,
          data: pdfBytes,
        });
        setZipProgress({ done: i + 1, total: eligibleRows.length });
      }

      const zipBlob = createZipBlob(entries);
      const safeQuizSlug =
        quiz.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'quiz';
      triggerBlobDownload(zipBlob, `${safeQuizSlug}-certificates.zip`);

      const skippedList = Array.from(skippedSet);
      setCertBanner({
        type: 'success',
        message:
          skippedList.length > 0
            ? `Exported ${entries.length} PDF certificates in ZIP. Note: ${skippedList.join(', ')} could not be embedded due to external host CORS.`
            : `Exported ${entries.length} A4 PDF certificates in ZIP.`,
      });
    } catch (err) {
      setCertBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to export certificates ZIP.',
      });
    } finally {
      setZipExporting(false);
      setZipProgress(null);
    }
  };

  const feedbackStats = useMemo(() => {
    const ratingValues: number[] = [];
    const perQuestion = feedbackQuestions.map((fq) => {
      const answered = feedbackSubmissions
        .map((sub) => sub.answers?.[fq.id])
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== '');

      if (fq.type === 'rating') {
        const nums = answered
          .map((v) => Number(v))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
        ratingValues.push(...nums);
        const avg =
          nums.length > 0
            ? Math.round((nums.reduce((acc, n) => acc + n, 0) / nums.length) * 10) / 10
            : null;
        const dist: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
        for (const n of nums) {
          const rounded = Math.round(n);
          if (dist[rounded] !== undefined) dist[rounded] += 1;
        }
        return { question: fq, count: nums.length, avg, dist };
      }

      if (fq.type === 'yesno' || fq.type === 'choice') {
        const optionKeys = fq.type === 'yesno' ? ['Yes', 'No'] : fq.options;
        const counts = new Map<string, number>();
        for (const opt of optionKeys) counts.set(opt, 0);
        for (const val of answered) {
          const str = String(val);
          counts.set(str, (counts.get(str) || 0) + 1);
        }
        return {
          question: fq,
          count: answered.length,
          optionCounts: Array.from(counts.entries()).map(([label, count]) => ({ label, count })),
        };
      }

      return {
        question: fq,
        count: answered.length,
        textAnswers: answered.map((v) => String(v)),
      };
    });

    const overallAvgRating =
      ratingValues.length > 0
        ? Math.round(
            (ratingValues.reduce((acc, n) => acc + n, 0) / ratingValues.length) * 10
          ) / 10
        : null;

    return {
      totalSubmissions: feedbackSubmissions.length,
      overallAvgRating,
      perQuestion,
    };
  }, [feedbackQuestions, feedbackSubmissions]);

  const handleExportFeedbackCsv = async () => {
    if (!quiz || !user || exportingType) return;
    setExportingType('feedback_csv');
    try {
      const dataset = buildFeedbackExportDataset(feedbackSubmissions, feedbackQuestions);
      const baseName = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'quiz'}-feedback`;
      downloadCsv(`${baseName}.csv`, dataset);
      await logAuditEvent(
        user.uid,
        'export_csv',
        quiz.id,
        quiz.id,
        `Exported ${feedbackSubmissions.length} feedback submissions to CSV`
      );
    } finally {
      setExportingType(null);
    }
  };

  const sameEmailResponseCount = useMemo(() => {
    if (!responseToDelete?.email) return 0;
    const targetEmail = responseToDelete.email.trim().toLowerCase();
    if (!targetEmail) return 0;
    return responses.filter((r) => r.email.trim().toLowerCase() === targetEmail).length;
  }, [responses, responseToDelete]);

  const handleConfirmDeleteResponse = async () => {
    if (!quiz || !user || !responseToDelete) return;
    const targetEmail = (responseToDelete.email || '').trim().toLowerCase();
    let removedIds: string[] = [responseToDelete.id];

    if (deleteAllForUser && sameEmailResponseCount > 1 && targetEmail) {
      removedIds = await deleteAllResponsesForEmail(quiz, targetEmail, user.uid);
    } else {
      await deleteSingleResponse(quiz, responseToDelete.id, user.uid);
    }

    removedIds.forEach((id) => fetchedAnswerIdsRef.current.delete(id));
    setAnswersMap((prev) => {
      const next = { ...prev };
      removedIds.forEach((id) => {
        delete next[id];
      });
      return next;
    });
    if (initialCountRef.current !== null) {
      initialCountRef.current = Math.max(0, initialCountRef.current - removedIds.length);
    }
    setResponseToDelete(null);
    setDeleteAllForUser(false);
  };

  const renderSortIcon = (key: string) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const isDark = isDarkSurface;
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
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`responses-${quizId || 'default'}-${activeView}`} />
        <Navbar />
        <FullPageSpinner label="Loading responses..." />
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`responses-${quizId || 'default'}-${activeView}`} />
        <Navbar />
        <div className="w-full max-w-full sm:max-w-lg mx-auto px-4 mt-8 sm:mt-12">
          <div className="p-6 ql-card text-center space-y-4">
            <p className="text-sm text-red-700 dark:text-red-400 wrap-anywhere">
              {error || 'Quiz not found'}
            </p>
            <div className="flex justify-center">
              <OwnerBackButton className="w-full sm:w-auto" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 transition-colors">
      <PainterlyBackground transitionKey={`responses-${quizId || 'default'}-${activeView}`} />
      <Navbar />

      <main className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6 ql-page-enter">
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <OwnerBackButton />
            <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-white truncate min-w-0">
              {quiz.title}
            </h1>
          </div>

          <div className="relative shrink-0" ref={headerMenuRef}>
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((prev) => !prev)}
              aria-expanded={headerMenuOpen}
              aria-haspopup="menu"
              aria-label="Response actions menu"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {headerMenuOpen && (
              <div
                role="menu"
                aria-label="Response actions"
                className="absolute right-0 top-12 w-56 max-w-[calc(100vw-2rem)] ql-card py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={responses.length === 0 || exportingType !== null}
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    handleExport('csv');
                  }}
                  className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-left"
                >
                  {exportingType === 'csv' ? (
                    <InlineSpinner className="w-4 h-4 shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">Export CSV {hasActiveFilters ? '(Filtered)' : ''}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={responses.length === 0 || exportingType !== null}
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    handleExport('xlsx');
                  }}
                  className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-left"
                >
                  {exportingType === 'xlsx' ? (
                    <InlineSpinner className="w-4 h-4 shrink-0" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">
                    Export Excel (.xlsx) {hasActiveFilters ? '(Filtered)' : ''}
                  </span>
                </button>

                <Link
                  to={`/quiz/${quiz.id}/share`}
                  role="menuitem"
                  onClick={() => setHeaderMenuOpen(false)}
                  className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors text-left"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Share Quiz</span>
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Top Tabs: Rectangular side-by-side boxes */}
        <div
          role="tablist"
          aria-label="Responses and Feedback views"
          className="grid grid-cols-2 gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'responses'}
            onClick={() =>
              updateQueryParams((next) => {
                next.delete('view');
              })
            }
            className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm border transition-all duration-200 active:scale-[0.99] ${
              activeView === 'responses'
                ? 'ql-btn-primary font-semibold'
                : 'bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <span className="truncate">Responses ({responses.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'feedback'}
            onClick={() =>
              updateQueryParams((next) => {
                next.set('view', 'feedback');
              })
            }
            className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm border transition-all duration-200 active:scale-[0.99] ${
              activeView === 'feedback'
                ? 'ql-btn-primary font-semibold'
                : 'bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">Feedback ({feedbackSubmissions.length})</span>
          </button>
        </div>

        {activeView === 'feedback' ? (
          <div key="feedback-view" className="space-y-6 ql-page-enter">
            {/* Feedback Export Bar */}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleExportFeedbackCsv}
                disabled={feedbackSubmissions.length === 0 || exportingType !== null}
                className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/80 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {exportingType === 'feedback_csv' ? (
                  <InlineSpinner />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Export Feedback CSV
              </button>
            </div>

            {/* Feedback Summary Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="ql-card p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Feedback Submissions
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {feedbackStats.totalSubmissions}
                </p>
              </div>
              <div className="ql-card p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Average Star Rating
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums inline-flex items-center gap-2">
                  {feedbackStats.overallAvgRating !== null ? (
                    <>
                      <span>{feedbackStats.overallAvgRating} / 5</span>
                      <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                    </>
                  ) : (
                    <span className="text-base font-medium text-slate-500">No ratings yet</span>
                  )}
                </p>
              </div>
              <div className="ql-card p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Feedback Form Status
                </p>
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  {quiz.feedbackConfig?.enabled
                    ? `Active (${feedbackQuestions.length} ${
                        feedbackQuestions.length === 1 ? 'question' : 'questions'
                      })`
                    : 'Disabled'}
                </p>
              </div>
            </section>

            {feedbackSubmissions.length === 0 ? (
              <div className="ql-card p-8 sm:p-12 text-center space-y-4">
                <MessageSquare className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  No feedback submitted yet.
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  {quiz.feedbackConfig?.enabled
                    ? 'Students can click "Share your feedback" on the quiz result screen after submitting.'
                    : 'Enable the feedback form and add questions in the Quiz Builder Feedback tab.'}
                </p>
                <Link
                  to={`/quiz/${quiz.id}/edit?tab=feedback`}
                  className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold"
                >
                  Configure Feedback Form
                </Link>
              </div>
            ) : (
              <>
                {/* Question Breakdown */}
                {feedbackStats.perQuestion.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Summary by Question
                    </h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {feedbackStats.perQuestion.map((stat, idx) => (
                        <div
                          key={stat.question.id}
                          className="ql-card p-5 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white wrap-anywhere">
                              F{idx + 1}. {stat.question.text}
                            </p>
                            <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                              {stat.count} {stat.count === 1 ? 'reply' : 'replies'}
                            </span>
                          </div>

                          {'avg' in stat && (
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <span className="text-lg font-bold tabular-nums">
                                  {stat.avg !== null ? `${stat.avg} / 5` : '—'}
                                </span>
                                {stat.avg !== null && (
                                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                                )}
                              </div>
                              <div className="space-y-1">
                                {[5, 4, 3, 2, 1].map((star) => {
                                  const c = stat.dist?.[star] || 0;
                                  const pct = stat.count > 0 ? Math.round((c / stat.count) * 100) : 0;
                                  return (
                                    <div key={star} className="flex items-center gap-2 text-xs">
                                      <span className="w-7 font-mono tabular-nums">{star}★</span>
                                      <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-amber-500"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                      <span className="w-8 text-right tabular-nums text-slate-500">
                                        {c}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {'optionCounts' in stat && stat.optionCounts && (
                            <div className="space-y-1.5">
                              {stat.optionCounts.map((oc) => {
                                const pct =
                                  stat.count > 0 ? Math.round((oc.count / stat.count) * 100) : 0;
                                return (
                                  <div key={oc.label} className="space-y-1 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium wrap-anywhere">{oc.label}</span>
                                      <span className="tabular-nums text-slate-500 shrink-0">
                                        {oc.count} ({pct}%)
                                      </span>
                                    </div>
                                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-slate-900 dark:bg-slate-100"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {'textAnswers' in stat && stat.textAnswers && (
                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                              {stat.textAnswers.length === 0 ? (
                                <p className="text-xs text-slate-500">No text responses yet.</p>
                              ) : (
                                stat.textAnswers.map((txt, tIdx) => (
                                  <p
                                    key={tIdx}
                                    className="text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-lg px-3 py-2 wrap-anywhere"
                                  >
                                    {txt}
                                  </p>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Individual Feedback Submissions */}
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Individual Feedback Submissions ({feedbackSubmissions.length})
                  </h2>
                  <div className="space-y-3">
                    {feedbackSubmissions.map((sub) => (
                      <div
                        key={sub.id}
                        className="ql-card p-5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Submitted {formatDateTime(sub.submittedAt)}
                          </span>
                          <Link
                            to={`/quiz/${quiz.id}/responses/${sub.responseId}`}
                            className="font-medium text-slate-700 dark:text-slate-300 hover:underline wrap-anywhere"
                          >
                            View quiz response ({sub.responseId})
                          </Link>
                        </div>

                        <div className="space-y-2.5">
                          {feedbackQuestions.map((fq, idx) => {
                            const rawVal = sub.answers?.[fq.id];
                            return (
                              <div key={fq.id} className="text-sm space-y-0.5">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 wrap-anywhere">
                                  F{idx + 1}. {fq.text}
                                </p>
                                <p className="text-slate-900 dark:text-slate-100 wrap-anywhere">
                                  {rawVal !== undefined && rawVal !== null && String(rawVal).trim()
                                    ? fq.type === 'rating'
                                      ? `${rawVal} / 5 ★`
                                      : String(rawVal)
                                    : '—'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        ) : (
          <div key="responses-view" className="space-y-6 ql-page-enter">
            {/* 1. Leaderboard Box (Top 10) */}
            <section className="ql-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Leaderboard (Top 10)
                  </h2>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={anonymizeLeaderboard}
                    onChange={(e) => setAnonymizeLeaderboard(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                  />
                  Anonymize names
                </label>
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No submissions yet. Top scores will appear here automatically.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {leaderboard.map((item, idx) => {
                    const displayName = anonymizeLeaderboard
                      ? `Student ${idx + 1}`
                      : item.respondentDetails?.full_name || item.email;
                    return (
                      <Link
                        key={item.id}
                        to={`/quiz/${quiz.id}/responses/${item.id}`}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-2 min-w-0"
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
              )}
            </section>

            {/* 1b. Certificates & Rank Issuance */}
            {(quiz.certificateEnabled || (quiz.certificateTypes?.length || 0) > 0) && (
              <section className="ql-card p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Award className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0" />
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Certificates &amp; Rank Issuance
                      </h2>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                          effectiveCertificatesReleased
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {effectiveCertificatesReleased
                          ? 'Released to students'
                          : 'Waiting for release'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {certSummary.eligibleCount} eligible out of {responses.length}{' '}
                      {responses.length === 1 ? 'submission' : 'submissions'}
                      {certSummary.breakdown.length > 0 && (
                        <>
                          {' · '}
                          {certSummary.breakdown
                            .map(([name, count]) => `${count} ${name}`)
                            .join(', ')}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={generatingCerts || responses.length === 0}
                      onClick={handleGenerateCertificates}
                      className="ql-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold disabled:opacity-50"
                    >
                      {generatingCerts ? (
                        <InlineSpinner className="w-3.5 h-3.5" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      {generatingCerts ? 'Generating...' : 'Generate certificates'}
                    </button>

                    <button
                      type="button"
                      disabled={zipExporting || certSummary.eligibleCount === 0}
                      onClick={handleDownloadAllCertificatesZip}
                      className="ql-btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      {zipExporting ? (
                        <InlineSpinner className="w-3.5 h-3.5" />
                      ) : (
                        <FileArchive className="w-3.5 h-3.5" />
                      )}
                      {zipExporting && zipProgress
                        ? `Exporting ${zipProgress.done}/${zipProgress.total}...`
                        : `Download all PDFs (ZIP)`}
                    </button>

                    <div className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
                      <label
                        htmlFor="resp-release-certs-switch"
                        className="text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Release certificates
                      </label>
                      <button
                        id="resp-release-certs-switch"
                        type="button"
                        role="switch"
                        aria-checked={effectiveCertificatesReleased}
                        disabled={togglingRelease}
                        onClick={handleToggleCertificatesReleased}
                        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/40 ${
                          togglingRelease ? 'opacity-55 cursor-wait' : 'cursor-pointer'
                        } ${
                          effectiveCertificatesReleased
                            ? 'bg-[var(--ql-btn-bg)]'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                            effectiveCertificatesReleased ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {certBanner && (
                  <p
                    role="status"
                    className={`text-xs rounded-lg px-3 py-2 border ${
                      certBanner.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900'
                        : certBanner.type === 'error'
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 border-red-200 dark:border-red-900'
                        : 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-900'
                    }`}
                  >
                    {certBanner.message}
                  </p>
                )}
              </section>
            )}

            {/* 2. All Students List (with Live Update Indicator, Search, Filters, Sort, Pagination) */}
            {newResponsesCount > 0 && (
              <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                  {newResponsesCount} new {newResponsesCount === 1 ? 'response' : 'responses'}{' '}
                  received live.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    initialCountRef.current = responses.length;
                    setNewResponsesCount(0);
                  }}
                  className="text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:underline self-start sm:self-auto"
                >
                  Dismiss
                </button>
              </div>
            )}

            {responses.length === 0 ? (
              <div className="ql-card p-6 sm:p-10 text-center space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  No responses yet. Share your link to start collecting.
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Submissions appear here automatically in real time as students complete the quiz.
                </p>
                <Link
                  to={`/quiz/${quiz.id}/share`}
                  className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold"
                >
                  <Share2 className="w-4 h-4" />
                  Open Share Page
                </Link>
              </div>
            ) : (
            <section className="ql-card overflow-hidden min-w-0">
              <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/80 space-y-4">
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
                      className="w-full pl-9 pr-3.5 py-2 min-h-[40px] text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowFilters((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium border rounded-xl transition-all duration-200 active:scale-[0.98] ${
                        showFilters || hasActiveFilters
                          ? 'ql-btn-primary border-transparent font-semibold'
                          : 'ql-btn-secondary bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                          onClick={() => handleSort('rank')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Rank
                          {renderSortIcon('rank')}
                        </button>
                      </th>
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
                      <th className="px-4 py-3 whitespace-nowrap">Certificate</th>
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
                      <th className="px-4 py-3 whitespace-nowrap text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {paginatedResponses.length === 0 ? (
                      <tr>
                        <td
                          colSpan={formFields.length + 8}
                          className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                        >
                          No responses match your current search or filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedResponses.map((resp) => {
                        const certPlan = resolvedCertsByRespId[resp.id];
                        return (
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
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            #{resp.rank || '—'}
                          </td>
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
                          <td className="px-4 py-3 whitespace-nowrap text-xs">
                            {quiz.certificateEnabled ? (
                              certPlan?.eligible ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium">
                                  <Award className="w-3 h-3 shrink-0" />
                                  {certPlan.typeName}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">
                                  Not eligible
                                </span>
                              )
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatDuration(resp.durationSeconds)}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap text-xs">
                            {formatDateTime(resp.submittedAt)}
                          </td>
                          <td
                            className="px-4 py-3 whitespace-nowrap text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteAllForUser(false);
                                setResponseToDelete(resp);
                              }}
                              aria-label={`Delete response and user data for ${
                                resp.respondentDetails?.full_name || resp.email || resp.id
                              }`}
                              title="Delete response and user data"
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-transparent hover:border-red-200 dark:hover:border-red-900/60 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                        );
                      })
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
            )}

            {/* 3. View Switch Section at Bottom: Summary Values + 2x2 Graphs */}
            <section className="space-y-4">
              {/* Filter Chips */}
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Summary metric filter"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'total', label: 'Total' },
                    { id: 'average', label: 'Average' },
                    { id: 'highest', label: 'Highest' },
                    { id: 'passRate', label: 'Pass Rate' },
                    { id: 'today', label: 'Today' },
                  ] as const
                ).map((chip) => {
                  const selected = summaryFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSummaryFilter(chip.id)}
                      className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border transition-colors ${
                        selected
                          ? 'ql-btn-primary font-semibold'
                          : 'bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* One Summary Box */}
              <div className="ql-card p-4 sm:p-5">
                {summaryFilter === 'all' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Total Responses
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {summary.total}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Average Score
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {summary.avgScore}
                        <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          / {summary.maxPossible}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Highest Score
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {summary.maxScore}
                        <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          / {summary.maxPossible}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Pass Rate (&ge;{quiz.passPercent}%)
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {summary.passRate}%
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Responses Today
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {summary.todayCount}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 py-1">
                    {summaryFilter === 'total' && (
                      <>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Total Responses
                        </p>
                        <p className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {summary.total}
                        </p>
                      </>
                    )}
                    {summaryFilter === 'average' && (
                      <>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Average Score
                        </p>
                        <p className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {summary.avgScore}
                          <span className="text-lg font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            / {summary.maxPossible}
                          </span>
                        </p>
                      </>
                    )}
                    {summaryFilter === 'highest' && (
                      <>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Highest Score
                        </p>
                        <p className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {summary.maxScore}
                          <span className="text-lg font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            / {summary.maxPossible}
                          </span>
                        </p>
                      </>
                    )}
                    {summaryFilter === 'passRate' && (
                      <>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Pass Rate (&ge;{quiz.passPercent}%)
                        </p>
                        <p className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {summary.passRate}%
                        </p>
                      </>
                    )}
                    {summaryFilter === 'today' && (
                      <>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Responses Today
                        </p>
                        <p className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {summary.todayCount}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* 2 x 2 Graphs Grid (preserved on phones) */}
              <div className="grid grid-cols-2 gap-3 sm:gap-5">
                <div className="ql-card p-2.5 sm:p-4 space-y-2 min-w-0 overflow-hidden">
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Score Distribution
                  </h2>
                  <div className="h-[160px] sm:h-[200px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={scoreDistributionData}
                        margin={{ top: 6, right: 6, left: -10, bottom: 2 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis
                          dataKey="band"
                          tick={{ fontSize: 10, fill: tickColor }}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          width={30}
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: tickColor }}
                        />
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

                <div className="ql-card p-2.5 sm:p-4 space-y-2 min-w-0 overflow-hidden">
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Per-Question Accuracy
                  </h2>
                  <div className="h-[160px] sm:h-[200px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={questionAccuracyData}
                        margin={{ top: 6, right: 6, left: -10, bottom: 2 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: tickColor }}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          width={34}
                          domain={[0, 100]}
                          tick={{ fontSize: 10, fill: tickColor }}
                        />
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

                <div className="ql-card p-2.5 sm:p-4 space-y-2 min-w-0 overflow-hidden">
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Submissions Over Time
                  </h2>
                  <div className="h-[160px] sm:h-[200px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={submissionsOverTimeData}
                        margin={{ top: 6, right: 8, left: -10, bottom: 2 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: tickColor }}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          width={30}
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: tickColor }}
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Line
                          type="monotone"
                          dataKey="count"
                          name="Submissions"
                          stroke="#3b82f6"
                          strokeWidth={2}
                          dot={{ r: 2.5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="ql-card p-2.5 sm:p-4 space-y-2 min-w-0 overflow-hidden flex flex-col">
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Pass vs Fail
                  </h2>
                  <div className="h-[160px] sm:h-[200px] w-full min-w-0 flex flex-col">
                    {responses.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center text-[11px] text-slate-500 dark:text-slate-400">
                        No submissions yet
                      </div>
                    ) : (
                      <>
                        <div className="flex-1 min-h-0">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={passFailData}
                                dataKey="count"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius="42%"
                                outerRadius="74%"
                                paddingAngle={2}
                                stroke="none"
                              >
                                {passFailData.map((entry) => (
                                  <Cell key={entry.name} fill={entry.fill} />
                                ))}
                              </Pie>
                              <Tooltip contentStyle={tooltipStyle} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            Pass: {passFailData[0].count}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                            Fail: {passFailData[1].count}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      <ConfirmDeleteModal
        key={responseToDelete?.id || 'delete-modal'}
        isOpen={Boolean(responseToDelete)}
        title="Delete response and user data?"
        description={
          responseToDelete
            ? `This permanently deletes the response, submitted personal details, quiz answers, and feedback for ${
                responseToDelete.respondentDetails?.full_name
                  ? `${responseToDelete.respondentDetails.full_name} (${responseToDelete.email})`
                  : responseToDelete.email || 'this respondent'
              }. This action cannot be undone.`
            : ''
        }
        confirmLabel={
          deleteAllForUser && sameEmailResponseCount > 1
            ? `Delete all ${sameEmailResponseCount} responses`
            : 'Delete response & data'
        }
        onCancel={() => {
          setResponseToDelete(null);
          setDeleteAllForUser(false);
        }}
        onConfirm={handleConfirmDeleteResponse}
      >
        {responseToDelete && sameEmailResponseCount > 1 && (
          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={deleteAllForUser}
              onChange={(e) => setDeleteAllForUser(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 accent-red-600 shrink-0"
            />
            <span>
              Also delete all <span className="font-semibold">{sameEmailResponseCount}</span>{' '}
              responses and stored user data for{' '}
              <span className="font-mono font-semibold">{responseToDelete.email}</span>
            </span>
          </label>
        )}
      </ConfirmDeleteModal>
    </div>
  );
};
