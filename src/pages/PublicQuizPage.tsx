import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  Lock,
  Mail,
  MessageSquare,
  PauseCircle,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  XCircle,
} from 'lucide-react';
import { CertificatePreview } from '../components/CertificatePreview';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { SafeImage } from '../components/SafeImage';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../firebase/authContext';
import {
  DEFAULT_PRIVACY_NOTICE,
  getOwnerPreviewQuiz,
  getPublicQuizBySlug,
  getStudentResponsesByEmail,
  gradePreviewLocally,
  normalizeAttemptLimitPerEmail,
  submitQuizFeedback,
  submitQuizInApp,
} from '../firebase/quizService';
import {
  EditableQuestion,
  FeedbackQuestionDoc,
  FormFieldDoc,
  QuestionDoc,
  QuizDoc,
  QuizResponseDoc,
  StudentAnswerDraft,
  SubmissionResult,
} from '../types/quiz';
import { getVisitQuizArtworkUrl } from '../utils/artBackground';
import {
  CertificateData,
  downloadCertificatePdf,
  extractStudentCertificateName,
  formatCertificateDate,
  generateCertificateId,
  resolveResponseCertificatePlan,
} from '../utils/certificate';
import { generateId, hashAccessCode, shuffleWithSeed } from '../utils/crypto';
import {
  formatClock,
  formatDateTime,
  formatDuration,
  isDarkBackground,
  isSafeImageSource,
  isValidEmail,
  isValidHttpsUrl,
  isValidPhone,
  normalizeImageUrl,
  parseUserAgent,
} from '../utils/format';
import { resolveQuizAppearance } from '../utils/quizTheme';

type Stage = 'loading' | 'unavailable' | 'access_code' | 'entry' | 'quiz' | 'result';

interface SavedSessionState {
  sessionId: string;
  startedAtMs: number;
  inQuiz: boolean;
  currentIdx: number;
  lockedQuestionIds: string[];
  answers: Record<string, StudentAnswerDraft>;
  respondentDetails: Record<string, string>;
  tabSwitchCount: number;
  verifiedAccessCode?: string;
  attemptInfo?: {
    attemptNumber: number;
    maxAttempts: number;
  };
}

const CountdownRingTimer: React.FC<{
  remainingSeconds: number;
  totalSeconds: number;
  textColor: string;
}> = ({ remainingSeconds, totalSeconds, textColor }) => {
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const ratio = totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const isUrgent = remainingSeconds <= 30;
  const ringStroke = isUrgent ? '#DC2626' : 'currentColor';

  return (
    <div
      className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full border ${
        isUrgent
          ? 'border-red-500/40 bg-red-500/10 text-red-600'
          : 'border-current/15 bg-black/5'
      }`}
      style={isUrgent ? undefined : { color: textColor }}
      aria-live="polite"
      aria-label={`Time remaining ${formatClock(remainingSeconds)}`}
    >
      <svg width="40" height="40" viewBox="0 0 44 44" className="-rotate-90 shrink-0">
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.18}
          strokeWidth="3.5"
        />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke={ringStroke}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.5s linear' }}
        />
      </svg>
      <span className="font-mono text-sm font-bold tabular-nums pr-1">
        {formatClock(remainingSeconds)}
      </span>
    </div>
  );
};

const OrganiserAvatar: React.FC<{
  name: string;
  photoUrl: string;
  accentColor: string;
  buttonTextColor: string;
}> = ({ name, photoUrl, accentColor, buttonTextColor }) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = useMemo(() => {
    const norm = normalizeImageUrl(photoUrl);
    return norm && isSafeImageSource(norm) ? norm : '';
  }, [photoUrl]);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'OR';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  }, [name]);

  if (safeSrc && !failed) {
    return (
      <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0">
        <img
          src={safeSrc}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-center"
        />
      </div>
    );
  }

  return (
    <div
      className="w-16 h-16 rounded-xl flex items-center justify-center font-semibold text-base shrink-0 select-none"
      style={{ backgroundColor: accentColor, color: buttonTextColor }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
};

export const PublicQuizPage: React.FC<{ isPreviewRoute?: boolean }> = ({
  isPreviewRoute = false,
}) => {
  const { slug, quizId: paramQuizId } = useParams<{ slug?: string; quizId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isPreview = isPreviewRoute || searchParams.get('preview') === '1';
  const { user, loading: authLoading } = useAuth();
  const { isDarkSurface } = useTheme();

  const [stage, setStage] = useState<Stage>('loading');
  const [unavailableTitle, setUnavailableTitle] = useState('Quiz not available');
  const [unavailableMsg, setUnavailableMsg] = useState(
    'This quiz link could not be found or is no longer active.'
  );

  const [quiz, setQuiz] = useState<QuizDoc | null>(null);
  const [rawQuestions, setRawQuestions] = useState<(QuestionDoc | EditableQuestion)[]>([]);
  const [formFields, setFormFields] = useState<FormFieldDoc[]>([]);
  const [feedbackQuestions, setFeedbackQuestions] = useState<FeedbackQuestionDoc[]>([]);

  // Background image load failure guard
  const [bgImgFailed, setBgImgFailed] = useState(false);

  // Access code gate
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [verifiedAccessCode, setVerifiedAccessCode] = useState('');
  const [accessCodeError, setAccessCodeError] = useState<string | null>(null);

  // Entry form & Quiz rules gating
  const [respondentDetails, setRespondentDetails] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [checkingResponses, setCheckingResponses] = useState(false);
  const [entryLookupError, setEntryLookupError] = useState<string | null>(null);
  const [completedLookup, setCompletedLookup] = useState<{
    email: string;
    attemptsUsed: number;
    maxAttempts: number;
    latestResponse: QuizResponseDoc;
  } | null>(null);
  const [attemptInfo, setAttemptInfo] = useState<{
    attemptNumber: number;
    maxAttempts: number;
  } | null>(null);
  const [rulesPanelOpen, setRulesPanelOpen] = useState(false);
  const [rulesScrolledToBottom, setRulesScrolledToBottom] = useState(false);
  const [rulesReadChecked, setRulesReadChecked] = useState(false);
  const rulesScrollRef = useRef<HTMLDivElement | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);

  // Forward-only Session & Quiz taking
  const [sessionId, setSessionId] = useState('');
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [lockedQuestionIds, setLockedQuestionIds] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, StudentAnswerDraft>>({});
  const [tabSwitchCount, setTabSwitchCount] = useState(0);

  // Timers
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [questionRemainingSeconds, setQuestionRemainingSeconds] = useState<number | null>(null);

  // Submission & Animated Score
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [animatedPercent, setAnimatedPercent] = useState(0);
  const [downloadingCertPdf, setDownloadingCertPdf] = useState(false);
  const [certDownloadNotice, setCertDownloadNotice] = useState<string | null>(null);
  const submittedOnceRef = useRef(false);
  const answersRef = useRef<Record<string, StudentAnswerDraft>>(answers);

  // Inline End-of-Quiz Feedback State
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackAnswers, setFeedbackAnswers] = useState<Record<string, string | number>>({});
  const [feedbackErrors, setFeedbackErrors] = useState<Record<string, string>>({});
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackSubmitError, setFeedbackSubmitError] = useState<string | null>(null);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  // Anti-screenshot & focus blur deterrence (Student quiz page only)
  const [isQuizBlurred, setIsQuizBlurred] = useState(false);
  const [protectionWarning, setProtectionWarning] = useState<string | null>(null);
  const [watermarkTime, setWatermarkTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const warningTimerRef = useRef<number | null>(null);

  const showProtectionWarning = useCallback((msg: string) => {
    setProtectionWarning(msg);
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current);
    }
    warningTimerRef.current = window.setTimeout(() => {
      setProtectionWarning(null);
    }, 6000);
  }, []);

  const artworkPool = useMemo(() => {
    if (!quiz) return [];
    const customList = (quiz.theme.backgroundArtworkUrls || [])
      .map((u) => normalizeImageUrl(u))
      .filter((u) => u && isSafeImageSource(u));
    if (customList.length > 0) return customList;
    const single = normalizeImageUrl(quiz.theme.backgroundImageUrl || '');
    return single && isSafeImageSource(single) ? [single] : [];
  }, [quiz]);

  const selectedArtworkUrl = useMemo(() => {
    if (!quiz || artworkPool.length === 0) return '';
    return getVisitQuizArtworkUrl(quiz.id, artworkPool);
  }, [quiz, artworkPool]);

  const studentWatermarkIdentity = useMemo(() => {
    const nameVal = (respondentDetails.full_name || '').trim();
    const emailField = formFields.find((f) => f.type === 'email' || f.key === 'email');
    const emailVal = (
      (emailField ? respondentDetails[emailField.key] : respondentDetails.email) || ''
    ).trim();
    if (nameVal && emailVal) return `${nameVal} (${emailVal})`;
    if (nameVal) return nameVal;
    if (emailVal) return emailVal;
    const firstNonEmpty = formFields
      .map((f) => (respondentDetails[f.key] || '').trim())
      .find(Boolean);
    return firstNonEmpty || 'Student';
  }, [respondentDetails, formFields]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    setBgImgFailed(false);
  }, [selectedArtworkUrl]);

  const hasActiveRules = Boolean(quiz?.showQuizRules && quiz.quizRules?.trim());

  useEffect(() => {
    if (!rulesPanelOpen || !hasActiveRules) return;
    const checkFit = () => {
      const el = rulesScrollRef.current;
      if (!el) return;
      if (el.scrollHeight <= el.clientHeight + 8) {
        setRulesScrolledToBottom(true);
      }
    };
    const rafId = requestAnimationFrame(checkFit);
    window.addEventListener('resize', checkFit);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', checkFit);
    };
  }, [rulesPanelOpen, hasActiveRules, quiz?.quizRules]);

  const handleRulesScroll = () => {
    const el = rulesScrollRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 10) {
      setRulesScrolledToBottom(true);
    }
  };

  // Deter right-click, copy, drag, DevTools/save/print shortcuts, and PrintScreen on student quiz page
  useEffect(() => {
    const preventContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    const preventDragStart = (e: DragEvent) => {
      e.preventDefault();
    };
    const preventCopyCut = (e: ClipboardEvent) => {
      e.preventDefault();
      showProtectionWarning('Copying quiz content is not allowed.');
    };
    const handlePrintScreen = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        e.stopPropagation();
        navigator.clipboard?.writeText('').catch(() => undefined);
        showProtectionWarning('Screenshots and copying of this quiz are not allowed.');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        handlePrintScreen(e);
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        const lower = e.key.toLowerCase();
        if (lower === 's' || lower === 'p' || lower === 'c' || lower === 'u') {
          e.preventDefault();
          e.stopPropagation();
          if (lower === 'c') {
            showProtectionWarning('Copying quiz content is not allowed.');
          }
        }
      }
    };

    document.addEventListener('contextmenu', preventContextMenu);
    document.addEventListener('dragstart', preventDragStart);
    document.addEventListener('copy', preventCopyCut);
    document.addEventListener('cut', preventCopyCut);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handlePrintScreen, true);

    return () => {
      document.removeEventListener('contextmenu', preventContextMenu);
      document.removeEventListener('dragstart', preventDragStart);
      document.removeEventListener('copy', preventCopyCut);
      document.removeEventListener('cut', preventCopyCut);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handlePrintScreen, true);
      if (warningTimerRef.current !== null) {
        window.clearTimeout(warningTimerRef.current);
      }
    };
  }, [showProtectionWarning]);

  // Blur active quiz whenever window loses focus or tab becomes hidden (timer continues running)
  useEffect(() => {
    if (stage !== 'quiz') {
      setIsQuizBlurred(false);
      return;
    }

    const syncBlurState = () => {
      if (document.hidden || !document.hasFocus()) {
        setIsQuizBlurred(true);
      } else {
        setIsQuizBlurred(false);
      }
    };

    const handleBlur = () => setIsQuizBlurred(true);
    const handleFocus = () => {
      if (!document.hidden) setIsQuizBlurred(false);
    };

    syncBlurState();
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', syncBlurState);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', syncBlurState);
    };
  }, [stage]);

  // Keep watermark clock current during quiz taking
  useEffect(() => {
    if (stage !== 'quiz') return;
    const updateClock = () => {
      setWatermarkTime(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 10000);
    return () => window.clearInterval(timer);
  }, [stage]);

  // Load quiz data
  useEffect(() => {
    if (isPreview && authLoading) return;

    let cancelled = false;
    (async () => {
      try {
        let loaded: {
          quiz: QuizDoc;
          questions: (QuestionDoc | EditableQuestion)[];
          formFields: FormFieldDoc[];
          feedbackQuestions?: FeedbackQuestionDoc[];
          redirectToSlug?: string;
        } | null = null;

        if (isPreview && paramQuizId) {
          if (!user) {
            setUnavailableTitle('Sign in required for preview');
            setUnavailableMsg('Please sign in with your organizer account to preview this quiz.');
            setStage('unavailable');
            return;
          }
          loaded = await getOwnerPreviewQuiz(paramQuizId);
        } else if (slug) {
          loaded = await getPublicQuizBySlug(slug);
        }

        if (cancelled) return;

        if (!loaded) {
          setUnavailableTitle('Quiz link not available');
          setUnavailableMsg('This link is invalid or the quiz is still in draft mode.');
          setStage('unavailable');
          return;
        }

        if (loaded.redirectToSlug && loaded.redirectToSlug !== slug) {
          navigate(`/${loaded.redirectToSlug}`, { replace: true });
          return;
        }

        const q = loaded.quiz;
        setQuiz(q);
        setRawQuestions(loaded.questions);
        setFormFields(loaded.formFields);
        setFeedbackQuestions(
          [...(loaded.feedbackQuestions || [])].sort((a, b) => a.position - b.position)
        );

        if (!isPreview) {
          if (q.status === 'paused') {
            setUnavailableTitle('Quiz temporarily paused');
            setUnavailableMsg(
              'The organizer has temporarily paused this quiz. Please check back later.'
            );
            setStage('unavailable');
            return;
          }
          if (q.status === 'closed') {
            setUnavailableTitle('Quiz closed');
            setUnavailableMsg('This quiz is closed and no longer accepting responses.');
            setStage('unavailable');
            return;
          }
          const now = new Date();
          if (q.startAt && now < q.startAt) {
            setUnavailableTitle('Quiz not yet open');
            setUnavailableMsg(`This quiz opens on ${formatDateTime(q.startAt)}.`);
            setStage('unavailable');
            return;
          }
          if (q.endAt && now > q.endAt) {
            setUnavailableTitle('Quiz closed');
            setUnavailableMsg(
              `This quiz ended on ${formatDateTime(q.endAt)} and is no longer accepting responses.`
            );
            setStage('unavailable');
            return;
          }
        }

        // Restore or create session ID & forward-only progress
        const storageKey = `quizlink_session_${q.id}`;
        const savedRaw = sessionStorage.getItem(storageKey);
        if (savedRaw && !isPreview) {
          try {
            const parsed = JSON.parse(savedRaw) as SavedSessionState;
            setSessionId(parsed.sessionId || generateId('sess'));
            setAnswers(parsed.answers || {});
            setRespondentDetails(parsed.respondentDetails || {});
            setTabSwitchCount(parsed.tabSwitchCount || 0);
            if (parsed.verifiedAccessCode) {
              setVerifiedAccessCode(parsed.verifiedAccessCode);
            }
            if (parsed.attemptInfo) {
              setAttemptInfo(parsed.attemptInfo);
            }
            const locked = Array.isArray(parsed.lockedQuestionIds) ? parsed.lockedQuestionIds : [];
            setLockedQuestionIds(locked);

            if (parsed.inQuiz && parsed.startedAtMs > 0 && loaded.questions.length > 0) {
              setStartedAtMs(parsed.startedAtMs);
              const safeIdx = Math.max(
                0,
                Math.min(loaded.questions.length - 1, Number(parsed.currentIdx) || 0)
              );
              setCurrentIdx(safeIdx);
              setStage('quiz');
              return;
            }
          } catch {
            setSessionId(generateId('sess'));
          }
        } else {
          setSessionId(generateId('sess'));
        }

        if (q.accessCodeHash && !isPreview) {
          setStage('access_code');
        } else {
          setStage('entry');
        }
      } catch (err) {
        if (!cancelled) {
          setUnavailableTitle('Unable to load quiz');
          setUnavailableMsg(err instanceof Error ? err.message : 'Please try again later.');
          setStage('unavailable');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug, paramQuizId, isPreview, user, authLoading, navigate]);

  // Deterministic session shuffle for questions & options
  const questions = useMemo(() => {
    if (!quiz || rawQuestions.length === 0) return [];
    const seedBase = sessionId || quiz.id;
    const orderedQs = quiz.shuffleQuestions
      ? shuffleWithSeed(rawQuestions, `${seedBase}:questions`)
      : [...rawQuestions];

    if (!quiz.shuffleOptions) return orderedQs;
    return orderedQs.map((q) => ({
      ...q,
      publicOptions:
        q.type === 'short' || q.type === 'truefalse'
          ? q.publicOptions
          : shuffleWithSeed(q.publicOptions, `${seedBase}:opts:${q.id}`),
    }));
  }, [quiz, rawQuestions, sessionId]);

  // Ensure resumed question never points at a previously locked question
  useEffect(() => {
    if (stage !== 'quiz' || questions.length === 0) return;
    const lockedSet = new Set(lockedQuestionIds);
    if (questions[currentIdx] && lockedSet.has(questions[currentIdx].id)) {
      const nextUnlockedIdx = questions.findIndex((q, idx) => idx > currentIdx && !lockedSet.has(q.id));
      if (nextUnlockedIdx !== -1) {
        setCurrentIdx(nextUnlockedIdx);
      }
    }
  }, [stage, questions, currentIdx, lockedQuestionIds]);

  // Persist session draft & forward-only lock index while taking quiz
  useEffect(() => {
    if (!quiz || isPreview || !sessionId || stage !== 'quiz') return;
    const payload: SavedSessionState = {
      sessionId,
      startedAtMs,
      inQuiz: true,
      currentIdx,
      lockedQuestionIds,
      answers,
      respondentDetails,
      tabSwitchCount,
      verifiedAccessCode,
      ...(attemptInfo ? { attemptInfo } : {}),
    };
    sessionStorage.setItem(`quizlink_session_${quiz.id}`, JSON.stringify(payload));
  }, [
    quiz,
    isPreview,
    sessionId,
    startedAtMs,
    currentIdx,
    lockedQuestionIds,
    answers,
    respondentDetails,
    tabSwitchCount,
    verifiedAccessCode,
    attemptInfo,
    stage,
  ]);

  // Tab switch detection
  useEffect(() => {
    if (!quiz?.tabSwitchTracking || stage !== 'quiz') return;
    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitchCount((c) => c + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [quiz?.tabSwitchTracking, stage]);

  const handleSubmitFinal = useCallback(async () => {
    if (!quiz || submitting || submittedOnceRef.current) return;
    submittedOnceRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const latestAnswers = answersRef.current;

      if (isPreview) {
        const previewRes = gradePreviewLocally(
          quiz,
          rawQuestions as EditableQuestion[],
          latestAnswers,
          startedAtMs
        );
        setResult(previewRes);
        setStage('result');
        return;
      }

      const deviceInfo = parseUserAgent(navigator.userAgent || '');
      const res = await submitQuizInApp({
        quizId: quiz.id,
        accessCode: verifiedAccessCode,
        sessionId,
        startedAtMs,
        tabSwitchCount,
        deviceInfo,
        respondentDetails,
        answers: latestAnswers,
      });

      const emailField = formFields.find((f) => f.type === 'email' || f.key === 'email');
      const submittedEmail = (
        (emailField ? respondentDetails[emailField.key] : respondentDetails.email) || ''
      )
        .trim()
        .toLowerCase();

      sessionStorage.removeItem(`quizlink_session_${quiz.id}`);
      setResult({
        ...res,
        email: submittedEmail,
        submittedAt: new Date(),
      });
      setStage('result');
    } catch (err: unknown) {
      submittedOnceRef.current = false;
      const rawMsg = err instanceof Error ? err.message.trim() : String(err);
      setSubmitError(rawMsg || 'Something went wrong while submitting. Please tap Submit again.');
    } finally {
      setSubmitting(false);
    }
  }, [
    quiz,
    submitting,
    isPreview,
    rawQuestions,
    startedAtMs,
    verifiedAccessCode,
    sessionId,
    tabSwitchCount,
    respondentDetails,
    formFields,
  ]);

  // Animate score count-up on result screen
  useEffect(() => {
    if (stage !== 'result' || !result?.showScoreImmediately) return;
    const target = result.percentage ?? 0;
    let rafId = 0;
    const duration = 700;
    const start = performance.now();

    const frame = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedPercent(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(frame);
      }
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [stage, result]);

  // Overall countdown timer
  useEffect(() => {
    if (!quiz || quiz.timeLimitMinutes <= 0 || stage !== 'quiz') {
      return;
    }
    const totalLimitSec = quiz.timeLimitMinutes * 60;
    const tick = () => {
      const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
      const left = Math.max(0, totalLimitSec - elapsed);
      setRemainingSeconds(left);
      if (left <= 0 && !submittedOnceRef.current) {
        handleSubmitFinal();
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [quiz, stage, startedAtMs, handleSubmitFinal]);

  const currentQuestion = questions[currentIdx];

  const handleAdvanceForward = useCallback(() => {
    if (!quiz || !currentQuestion || submitting || submittedOnceRef.current) return;
    const qId = currentQuestion.id;
    const isLastQuestion = currentIdx >= questions.length - 1;

    // On the last question, submit atomically without racing lock_step vs submit
    if (isLastQuestion) {
      handleSubmitFinal();
      return;
    }

    // Lock current question permanently
    setLockedQuestionIds((prev) => (prev.includes(qId) ? prev : [...prev, qId]));

    setCurrentIdx((i) => i + 1);
  }, [quiz, currentQuestion, submitting, currentIdx, questions.length, handleSubmitFinal]);

  // Optional per-question timer (forward-only)
  useEffect(() => {
    if (stage !== 'quiz' || !currentQuestion || currentQuestion.timeLimitSeconds <= 0) {
      setQuestionRemainingSeconds(null);
      return;
    }
    setQuestionRemainingSeconds(currentQuestion.timeLimitSeconds);
    const interval = setInterval(() => {
      setQuestionRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          handleAdvanceForward();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [stage, currentIdx, currentQuestion, handleAdvanceForward]);

  const handleVerifyAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz) return;
    setAccessCodeError(null);
    const hash = await hashAccessCode(quiz.id, accessCodeInput);
    if (hash === quiz.accessCodeHash) {
      setVerifiedAccessCode(accessCodeInput.trim());
      setStage('entry');
    } else {
      setAccessCodeError('Incorrect access code. Please check with your quiz organizer.');
    }
  };

  const handleStartQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentChecked || (hasActiveRules && !rulesReadChecked) || !quiz || checkingResponses) return;

    setEntryLookupError(null);
    const errors: Record<string, string> = {};
    let emailFieldKey = 'email';
    let emailVal = '';
    for (const f of formFields) {
      const val = (respondentDetails[f.key] || '').trim();
      if ((f.required || f.type === 'email') && !val) {
        errors[f.key] = `${f.label} is required.`;
        continue;
      }
      if (f.type === 'email' || f.key === 'email') {
        emailFieldKey = f.key;
        emailVal = val;
        if (!isValidEmail(val)) {
          errors[f.key] = 'Please enter a valid email address.';
        }
      } else if (f.type === 'phone' && val && !isValidPhone(val)) {
        errors[f.key] = 'Enter 7 to 15 digits (optional + prefix).';
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const normalizedEmail = (emailVal || respondentDetails[emailFieldKey] || '').trim().toLowerCase();
    if (normalizedEmail) {
      setRespondentDetails((prev) => ({
        ...prev,
        [emailFieldKey]: normalizedEmail,
      }));
    }

    const maxAttempts = normalizeAttemptLimitPerEmail(quiz.attemptLimitPerEmail);

    if (!isPreview && normalizedEmail) {
      setCheckingResponses(true);
      try {
        const existingResponses = await getStudentResponsesByEmail(quiz.id, normalizedEmail);
        const attemptsUsed = existingResponses.length;

        if (maxAttempts > 0 && attemptsUsed >= maxAttempts) {
          const latestResponse = existingResponses[existingResponses.length - 1];
          setCompletedLookup({
            email: normalizedEmail,
            attemptsUsed,
            maxAttempts,
            latestResponse,
          });
          return;
        }

        setCompletedLookup(null);
        setAttemptInfo({
          attemptNumber: attemptsUsed + 1,
          maxAttempts,
        });
      } catch (err) {
        setEntryLookupError(
          err instanceof Error
            ? err.message
            : 'Unable to check previous attempts right now. Please try again.'
        );
        return;
      } finally {
        setCheckingResponses(false);
      }
    } else {
      setCompletedLookup(null);
      setAttemptInfo({
        attemptNumber: 1,
        maxAttempts,
      });
    }

    submittedOnceRef.current = false;
    setAnswers({});
    setLockedQuestionIds([]);
    setSubmitError(null);
    setResult(null);
    setTabSwitchCount(0);
    setSessionId(generateId('sess'));
    setStartedAtMs(Date.now());
    setCurrentIdx(0);
    setStage('quiz');
  };

  const handleViewCompletedResult = () => {
    if (!quiz || !completedLookup) return;
    const latest = completedLookup.latestResponse;
    const isPending = latest.graded === false;
    const emailField = formFields.find((f) => f.type === 'email' || f.key === 'email');
    const emailKey = emailField?.key || 'email';

    setRespondentDetails((prev) => ({
      ...prev,
      ...latest.respondentDetails,
      [emailKey]: latest.email || completedLookup.email,
      email: latest.email || completedLookup.email,
    }));

    setResult({
      responseId: latest.id,
      thankYouMessage: quiz.thankYouMessage || 'Thank you for completing this assessment.',
      resultMessage: quiz.resultMessage || '',
      showScoreImmediately: !isPending && quiz.showScoreImmediately,
      showAnswersAfterSubmit: false,
      score: latest.score,
      totalPoints: latest.totalPoints,
      percentage: latest.percentage,
      passed: latest.passed,
      rank: latest.rank,
      durationSeconds: latest.durationSeconds,
      passPercent: quiz.passPercent,
      pendingGrading: isPending,
      email: latest.email || completedLookup.email,
      submittedAt: latest.submittedAt,
      certificateTypeId: latest.certificateTypeId,
    });
    setStage('result');
  };

  const handleSelectOption = (q: QuestionDoc, optionId: string) => {
    if (lockedQuestionIds.includes(q.id)) return;
    setAnswers((prev) => {
      const existing = prev[q.id] || { selectedOptionIds: [], text: '' };
      if (q.type === 'multiple') {
        const exists = existing.selectedOptionIds.includes(optionId);
        const nextIds = exists
          ? existing.selectedOptionIds.filter((id) => id !== optionId)
          : [...existing.selectedOptionIds, optionId];
        return { ...prev, [q.id]: { ...existing, selectedOptionIds: nextIds } };
      }
      return { ...prev, [q.id]: { ...existing, selectedOptionIds: [optionId] } };
    });
  };

  const handleShortTextChange = (qId: string, text: string) => {
    if (lockedQuestionIds.includes(qId)) return;
    setAnswers((prev) => ({
      ...prev,
      [qId]: { selectedOptionIds: [], text },
    }));
  };

  useEffect(() => {
    if (!quiz || !result?.responseId || result.isPreview) return;
    if (sessionStorage.getItem(`quizlink_feedback_submitted_${quiz.id}_${result.responseId}`) === '1') {
      setFeedbackSubmitted(true);
    }
  }, [quiz, result]);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz || !result || submittingFeedback || feedbackSubmitted) return;

    const errs: Record<string, string> = {};
    for (const fq of feedbackQuestions) {
      if (!fq.required) continue;
      const val = feedbackAnswers[fq.id];
      if (
        val === undefined ||
        val === null ||
        (typeof val === 'string' && !val.trim()) ||
        (typeof val === 'number' && val <= 0)
      ) {
        errs[fq.id] = 'This question is required.';
      }
    }
    setFeedbackErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmittingFeedback(true);
    setFeedbackSubmitError(null);
    try {
      if (!isPreview && !result.isPreview) {
        await submitQuizFeedback({
          quizId: quiz.id,
          responseId: result.responseId,
          answers: feedbackAnswers,
        });
        sessionStorage.setItem(
          `quizlink_feedback_submitted_${quiz.id}_${result.responseId}`,
          '1'
        );
      }
      setFeedbackSubmitted(true);
      setFeedbackOpen(false);
    } catch (err) {
      setFeedbackSubmitError(
        err instanceof Error ? err.message : 'Unable to submit feedback right now.'
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (stage === 'loading') {
    return (
      <div className="min-h-screen relative flex items-center justify-center px-4">
        <PainterlyBackground transitionKey="quiz-loading" />
        <FullPageSpinner label="Loading quiz..." />
      </div>
    );
  }

  if (stage === 'unavailable' || !quiz) {
    return (
      <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-6">
        <PainterlyBackground transitionKey="quiz-unavailable" />
        <div className="w-full max-w-full sm:max-w-md ql-card p-6 sm:p-8 text-center space-y-4 ql-page-enter">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center mx-auto">
            {unavailableTitle.toLowerCase().includes('paused') ? (
              <PauseCircle className="w-6 h-6 text-amber-600" />
            ) : (
              <AlertCircle className="w-6 h-6 text-slate-600 dark:text-slate-300" />
            )}
          </div>
          <h1 className="font-display heading-fluid font-bold text-slate-900 dark:text-white wrap-anywhere">
            {unavailableTitle}
          </h1>
          <p className="text-base sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed wrap-anywhere">
            {unavailableMsg}
          </p>
          <Link
            to="/"
            className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] text-sm font-semibold"
          >
            Go to QuizLink
          </Link>
        </div>
      </div>
    );
  }

  const hasBgImg = Boolean(selectedArtworkUrl && !bgImgFailed);
  const validOrganisers = (quiz.organisers || []).filter((org) => Boolean(org.name.trim()));
  const validWhatsappUrl = isValidHttpsUrl(quiz.whatsappGroupUrl || '', false)
    ? (quiz.whatsappGroupUrl || '').trim()
    : '';
  const appearance = resolveQuizAppearance(quiz.theme, isDarkSurface);
  const {
    cardSurfaceClass,
    cardSurfaceStyle,
    textColor,
    isLightText,
    buttonColor,
    buttonTextColor,
    accentColor,
    pageBackgroundColor,
    fontFamilyCss,
    titleStyle,
    bodyStyle,
    optionIdleClass,
    optionIdleStyle,
    dividerStyle,
  } = appearance;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="min-h-screen relative flex flex-col transition-colors quiz-protected-surface quiz-no-print"
      style={{ fontFamily: fontFamilyCss }}
    >
      <PainterlyBackground
        transitionKey={`quiz-${quiz.id}`}
        artworkUrl={hasBgImg ? selectedArtworkUrl : ''}
        onArtworkError={() => setBgImgFailed(true)}
        useDarkOverlay={isLightText}
        customBackgroundColor={hasBgImg ? undefined : pageBackgroundColor}
      />

      {/* Moving faint watermark during active quiz taking */}
      {stage === 'quiz' && !isQuizBlurred && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 pointer-events-none select-none overflow-hidden"
        >
          <div
            className={`quiz-watermark-drift absolute -inset-24 grid grid-cols-2 sm:grid-cols-3 gap-12 place-items-center ${
              isLightText ? 'text-white/[0.085]' : 'text-slate-900/[0.075]'
            }`}
          >
            {Array.from({ length: 12 }).map((_, i) => (
              <span
                key={i}
                className="font-mono text-xs sm:text-sm font-semibold whitespace-nowrap -rotate-24 tracking-wide"
              >
                {studentWatermarkIdentity} · {watermarkTime}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Protection warning banner (PrintScreen / Copy attempt) */}
      {protectionWarning && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] bg-amber-950/95 text-amber-50 border border-amber-500/40 rounded-xl px-4 py-3 shadow-xl flex items-center gap-2.5 text-xs font-medium backdrop-blur-md wrap-anywhere"
        >
          <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="flex-1">{protectionWarning}</span>
        </div>
      )}

      {/* Focus / tab-hidden blur overlay */}
      {stage === 'quiz' && isQuizBlurred && (
        <div
          onClick={() => {
            if (!document.hidden && document.hasFocus()) {
              setIsQuizBlurred(false);
            }
          }}
          className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-slate-950/45 backdrop-blur-md"
          role="alert"
        >
          <div className="max-w-sm w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-white/70 dark:border-slate-700 rounded-2xl p-6 sm:p-7 text-center space-y-3 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
              <PauseCircle className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-bold text-slate-900 dark:text-white">
              Quiz paused. Return to this tab to continue.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your countdown timer continues running. Click anywhere on the quiz window once
              focused to resume.
            </p>
          </div>
        </div>
      )}

      {isPreview && (
        <div className="relative z-20 bg-slate-900/95 backdrop-blur-md text-white px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-medium">
            <Eye className="w-4 h-4 shrink-0" />
            Preview Mode — Responses are not saved
          </span>
          <Link to={`/quiz/${quiz.id}/edit`} className="underline hover:text-slate-200">
            Return to Builder
          </Link>
        </div>
      )}

      <main
        className={`relative z-10 flex-1 w-full max-w-full sm:max-w-2xl mx-auto px-4 py-5 sm:py-10 space-y-5 transition-all duration-200 ${
          stage === 'quiz' && isQuizBlurred ? 'blur-xl pointer-events-none select-none' : ''
        }`}
      >
        {/* STAGE: ACCESS CODE */}
        {stage === 'access_code' && (
          <motion.form
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            onSubmit={handleVerifyAccessCode}
            className={`rounded-2xl border overflow-hidden ${cardSurfaceClass}`}
            style={cardSurfaceStyle}
          >
            {quiz.theme.bannerUrl && (
              <SafeImage
                src={quiz.theme.bannerUrl}
                alt={`${quiz.title} banner`}
                className="w-full aspect-video sm:aspect-[16/6] object-cover object-center block"
              />
            )}

            <div className="p-5 sm:p-8 space-y-5">
              <div className="flex flex-col min-[360px]:flex-row min-[360px]:items-center gap-3 sm:gap-4">
                {quiz.theme.logoUrl ? (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/95 border border-slate-200/80 p-1.5 sm:p-2 shrink-0 flex items-center justify-center shadow-xs">
                    <SafeImage
                      src={quiz.theme.logoUrl}
                      alt={`${quiz.title} logo`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: buttonColor, color: buttonTextColor }}
                  >
                    <Lock className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="wrap-anywhere" style={titleStyle}>
                    {quiz.title}
                  </h1>
                  <p className="text-xs opacity-75">Access code required to continue</p>
                </div>
              </div>

              <div>
                <label htmlFor="access-code-field" className="block text-sm font-medium mb-1.5">
                  Enter Access Code
                </label>
                <input
                  id="access-code-field"
                  type="text"
                  required
                  value={accessCodeInput}
                  onChange={(e) => setAccessCodeInput(e.target.value)}
                  placeholder="Enter code provided by organizer"
                  className="w-full px-4 py-3 min-h-[48px] text-base bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              {accessCodeError && (
                <p
                  role="alert"
                  className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 wrap-anywhere"
                >
                  {accessCodeError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3.5 min-h-[48px] rounded-xl text-sm font-semibold shadow-sm transition-all duration-200 active:scale-[0.98] hover:opacity-95"
                style={{
                  backgroundColor: buttonColor,
                  color: buttonTextColor,
                  fontFamily: fontFamilyCss,
                }}
              >
                Continue
              </button>
            </div>
          </motion.form>
        )}

        {/* STAGE: ENTRY / START SCREEN */}
        {stage === 'entry' && (
          <motion.form
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            onSubmit={handleStartQuiz}
            noValidate
            className={`rounded-2xl border overflow-hidden ${cardSurfaceClass}`}
            style={cardSurfaceStyle}
          >
            {quiz.theme.bannerUrl && (
              <SafeImage
                src={quiz.theme.bannerUrl}
                alt={`${quiz.title} banner`}
                className="w-full aspect-video sm:aspect-[16/6] object-cover object-center block"
              />
            )}

            <div className="p-5 sm:p-8 space-y-6">
              <div className="space-y-3 border-b pb-5" style={dividerStyle}>
                {quiz.theme.welcomeCoverUrl && (
                  <SafeImage
                    src={quiz.theme.welcomeCoverUrl}
                    alt={`${quiz.title} cover`}
                    className="w-full max-w-full max-h-56 object-cover object-center rounded-xl mb-1"
                  />
                )}
                <div className="flex flex-col min-[360px]:flex-row min-[360px]:items-center gap-3 sm:gap-4">
                  {quiz.theme.logoUrl && (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/95 border border-slate-200/80 p-1.5 sm:p-2 shrink-0 flex items-center justify-center shadow-xs">
                      <SafeImage
                        src={quiz.theme.logoUrl}
                        alt={`${quiz.title} logo`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <h1 className="min-w-0 flex-1 wrap-anywhere" style={titleStyle}>
                    {quiz.title}
                  </h1>
                </div>
                {quiz.description && (
                  <p className="opacity-90 wrap-anywhere" style={bodyStyle}>
                    {quiz.description}
                  </p>
                )}
                {quiz.welcomeMessage && (
                  <p className="opacity-90 wrap-anywhere" style={bodyStyle}>
                    {quiz.welcomeMessage}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-2 opacity-75">
                  <span className="tabular-nums font-medium">{questions.length} questions</span>
                  {quiz.timeLimitMinutes > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-medium">
                        {quiz.timeLimitMinutes} min time limit
                      </span>
                    </>
                  )}
                </div>
              </div>

              {hasActiveRules && (
                <div
                  className={`rounded-xl border p-4 space-y-3 text-left ${optionIdleClass}`}
                  style={optionIdleStyle}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 shrink-0 mt-1" style={{ color: accentColor }} />
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold">Quiz rules</h2>
                        {!rulesPanelOpen && (
                          <p
                            className="text-xs opacity-80 mt-0.5 line-clamp-2 wrap-anywhere cursor-pointer"
                            onClick={() => setRulesPanelOpen(true)}
                          >
                            {quiz.quizRules}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRulesPanelOpen((open) => !open)}
                      className="w-full sm:w-auto px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold shrink-0 transition-opacity hover:opacity-95"
                      style={{
                        backgroundColor: buttonColor,
                        color: buttonTextColor,
                        fontFamily: fontFamilyCss,
                      }}
                    >
                      {rulesPanelOpen ? 'Hide rules' : 'Read rules'}
                    </button>
                  </div>

                  {rulesPanelOpen && (
                    <div className="space-y-3 pt-2 border-t" style={dividerStyle}>
                      <div
                        ref={rulesScrollRef}
                        onScroll={handleRulesScroll}
                        tabIndex={0}
                        aria-label="Full quiz rules"
                        className="max-h-56 overflow-y-auto rounded-lg border p-3.5 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere bg-white/85 text-slate-900 border-slate-200/90"
                      >
                        {quiz.quizRules}
                      </div>

                      <div className="space-y-1.5">
                        <label
                          className={`flex items-start gap-2.5 ${
                            rulesScrolledToBottom ? 'cursor-pointer' : 'cursor-not-allowed opacity-65'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={rulesReadChecked}
                            disabled={!rulesScrolledToBottom}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setRulesReadChecked(checked);
                              if (!checked) {
                                setConsentChecked(false);
                              }
                            }}
                            className="w-5 h-5 rounded border-slate-300 mt-0.5 shrink-0"
                          />
                          <span className="text-sm font-medium">I have read the rules</span>
                        </label>
                        {!rulesScrolledToBottom && (
                          <p className="text-xs opacity-80">
                            Scroll to the bottom of the rules to enable this checkbox.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

            {completedLookup ? (
              <div className="space-y-5 text-left">
                <div
                  className={`rounded-xl border p-5 space-y-4 ${optionIdleClass}`}
                  style={optionIdleStyle}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: buttonColor, color: buttonTextColor }}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-base sm:text-lg font-bold wrap-anywhere">
                        You have already completed this quiz.
                      </h2>
                      <p className="text-xs opacity-80 wrap-anywhere">
                        {completedLookup.email} · Attempts used: {completedLookup.attemptsUsed} of{' '}
                        {completedLookup.maxAttempts} · Submitted{' '}
                        {formatDateTime(completedLookup.latestResponse.submittedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      className={`rounded-xl border p-3.5 ${
                        isLightText ? 'bg-white/10 text-white' : 'bg-white/90 text-slate-900'
                      }`}
                      style={{ borderColor: dividerStyle.borderColor }}
                    >
                      <p className="text-xs font-medium opacity-75">Latest Score</p>
                      <p className="text-base font-bold tabular-nums mt-1">
                        {completedLookup.latestResponse.graded === false
                          ? 'Pending grading'
                          : !quiz.showScoreImmediately
                          ? 'Recorded'
                          : `${completedLookup.latestResponse.score} / ${completedLookup.latestResponse.totalPoints} (${completedLookup.latestResponse.percentage}%)`}
                      </p>
                    </div>
                    <div
                      className={`rounded-xl border p-3.5 ${
                        isLightText ? 'bg-white/10 text-white' : 'bg-white/90 text-slate-900'
                      }`}
                      style={{ borderColor: dividerStyle.borderColor }}
                    >
                      <p className="text-xs font-medium opacity-75">Status</p>
                      <p className="text-base font-bold mt-1">
                        {completedLookup.latestResponse.graded === false
                          ? 'Pending grading'
                          : !quiz.showScoreImmediately
                          ? 'Completed'
                          : completedLookup.latestResponse.passed
                          ? 'Passed'
                          : 'Failed'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handleViewCompletedResult}
                    className="flex-1 py-3.5 min-h-[48px] rounded-xl text-sm sm:text-base font-semibold shadow-sm transition-transform active:scale-[0.99] hover:opacity-95"
                    style={{
                      backgroundColor: buttonColor,
                      color: buttonTextColor,
                      fontFamily: fontFamilyCss,
                    }}
                  >
                    View my result
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompletedLookup(null);
                      setEntryLookupError(null);
                    }}
                    className={`sm:w-auto px-5 py-3.5 min-h-[48px] rounded-xl border text-sm font-medium transition-colors ${optionIdleClass}`}
                    style={optionIdleStyle}
                  >
                    Use a different email
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {formFields.map((field) => {
                    const value = respondentDetails[field.key] || '';
                    const err = fieldErrors[field.key];
                    const inputId = `ff-${field.id}`;
                    return (
                      <div key={field.id} className="space-y-1.5">
                        <label htmlFor={inputId} className="block text-sm font-medium">
                          {field.label}
                          {(field.required || field.type === 'email') && (
                            <span className="text-red-500 ml-1" aria-hidden="true">
                              *
                            </span>
                          )}
                        </label>

                        {field.type === 'dropdown' || field.type === 'select' ? (
                          <select
                            id={inputId}
                            value={value}
                            onChange={(e) =>
                              setRespondentDetails((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-3 min-h-[48px] text-base sm:text-sm bg-white text-slate-900 border border-slate-300 rounded-xl"
                          >
                            <option value="">Select {field.label}...</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.type === 'yesno' ? (
                          <select
                            id={inputId}
                            value={value}
                            onChange={(e) =>
                              setRespondentDetails((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-3 min-h-[48px] text-base sm:text-sm bg-white text-slate-900 border border-slate-300 rounded-xl"
                          >
                            <option value="">Select...</option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </select>
                        ) : (
                          <input
                            id={inputId}
                            type={
                              field.type === 'email'
                                ? 'email'
                                : field.type === 'number'
                                ? 'number'
                                : field.type === 'phone'
                                ? 'tel'
                                : 'text'
                            }
                            value={value}
                            onChange={(e) =>
                              setRespondentDetails((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-3 min-h-[48px] text-base sm:text-sm bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                          />
                        )}

                        {err && (
                          <p role="alert" className="text-xs font-medium text-red-500 wrap-anywhere">
                            {err}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Privacy Notice & Consent */}
                <div className="rounded-xl bg-white/85 border border-slate-200/80 text-slate-800 p-4 space-y-3 text-xs leading-relaxed shadow-xs text-left">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-900">Privacy &amp; Quiz Rules</p>
                      <p className="mt-0.5 wrap-anywhere">
                        {quiz.privacyNotice?.trim() || DEFAULT_PRIVACY_NOTICE}
                      </p>
                    </div>
                  </div>
                  <label
                    className={`flex items-start gap-2.5 pt-1 ${
                      hasActiveRules && !rulesReadChecked
                        ? 'cursor-not-allowed opacity-60'
                        : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      disabled={hasActiveRules && !rulesReadChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="w-5 h-5 rounded border-slate-300 mt-0.5 shrink-0"
                    />
                    <span className="text-sm font-medium text-slate-900">
                      I agree that all my details will be with the quiz organiser.
                    </span>
                  </label>
                  {hasActiveRules && !rulesReadChecked && (
                    <p className="text-xs text-slate-600">
                      Open and confirm the quiz rules above before agreeing.
                    </p>
                  )}
                </div>

                {entryLookupError && (
                  <div
                    role="alert"
                    className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5 wrap-anywhere text-left"
                  >
                    {entryLookupError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    checkingResponses ||
                    !consentChecked ||
                    (hasActiveRules && !rulesReadChecked) ||
                    questions.length === 0
                  }
                  className="w-full py-3.5 min-h-[50px] rounded-xl text-base font-semibold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed transition-transform active:scale-[0.99] hover:opacity-95 inline-flex items-center justify-center gap-2"
                  style={{
                    backgroundColor: buttonColor,
                    color: buttonTextColor,
                    fontFamily: fontFamilyCss,
                  }}
                >
                  {checkingResponses && <InlineSpinner className="w-4 h-4" />}
                  {checkingResponses ? 'Checking responses...' : 'Continue'}
                </button>
              </>
            )}
            </div>
          </motion.form>
        )}

        {/* STAGE: FORWARD-ONLY QUIZ TAKING */}
        {stage === 'quiz' && currentQuestion && (
          <div className="space-y-4">
            {/* Progress & Countdown Ring Header (with optional Brand Banner + Logo) */}
            <div
              className={`rounded-2xl border overflow-hidden ${cardSurfaceClass}`}
              style={cardSurfaceStyle}
            >
              {quiz.theme.bannerUrl && (
                <SafeImage
                  src={quiz.theme.bannerUrl}
                  alt={`${quiz.title} banner`}
                  className="w-full aspect-video sm:aspect-[16/6] object-cover object-center block"
                />
              )}
              <div className="p-4 sm:p-5 space-y-3">
                {quiz.theme.logoUrl && (
                  <div className="flex flex-col min-[360px]:flex-row min-[360px]:items-center gap-3 pb-2 border-b" style={dividerStyle}>
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/95 border border-slate-200/80 p-1.5 sm:p-2 shrink-0 flex items-center justify-center shadow-xs">
                      <SafeImage
                        src={quiz.theme.logoUrl}
                        alt={`${quiz.title} logo`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="min-w-0 flex-1 font-bold text-base sm:text-lg wrap-anywhere">
                      {quiz.title}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider opacity-75">
                        Progress
                      </span>
                      {attemptInfo && (attemptInfo.attemptNumber > 1 || attemptInfo.maxAttempts > 1) && (
                        <span
                          className="text-xs font-semibold px-2 py-0.5 rounded-full border border-current/20 bg-black/5 tabular-nums"
                          style={{ color: textColor }}
                        >
                          {attemptInfo.maxAttempts > 0
                            ? `Attempt ${attemptInfo.attemptNumber} of ${attemptInfo.maxAttempts}`
                            : `Attempt ${attemptInfo.attemptNumber}`}
                        </span>
                      )}
                    </div>
                    <p className="text-sm sm:text-base font-bold tabular-nums">
                      Question {currentIdx + 1} of {questions.length}
                    </p>
                  </div>

                  {remainingSeconds !== null && quiz.timeLimitMinutes > 0 && (
                    <CountdownRingTimer
                      remainingSeconds={remainingSeconds}
                      totalSeconds={quiz.timeLimitMinutes * 60}
                      textColor={textColor}
                    />
                  )}
                </div>

                <div className="w-full h-2.5 bg-slate-300/40 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    initial={false}
                    animate={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    style={{ backgroundColor: accentColor }}
                  />
                </div>
              </div>
            </div>

            {/* Animated Question Card (Forward-only: no Previous, no Palette, no Review) */}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuestion.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className={`rounded-2xl border p-5 sm:p-8 space-y-5 ${cardSurfaceClass}`}
                style={cardSurfaceStyle}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium opacity-75">
                    {currentQuestion.type === 'multiple'
                      ? 'Select all that apply'
                      : currentQuestion.type === 'short'
                      ? 'Short text answer'
                      : currentQuestion.type === 'truths_lie'
                      ? 'Two truths and one lie'
                      : 'Select one option'}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    {questionRemainingSeconds !== null && (
                      <span
                        className={`font-mono font-semibold ${
                          questionRemainingSeconds <= 30 ? 'text-red-600' : 'text-amber-600'
                        }`}
                      >
                        Question time: {formatClock(questionRemainingSeconds)}
                      </span>
                    )}
                    <span className="opacity-75">
                      {currentQuestion.points} {currentQuestion.points === 1 ? 'pt' : 'pts'}
                      {currentQuestion.negativePoints > 0 &&
                        ` (−${currentQuestion.negativePoints} wrong)`}
                    </span>
                  </div>
                </div>

                {/* Optional Question Image shown above question text */}
                {currentQuestion.imageUrl && (
                  <SafeImage
                    src={currentQuestion.imageUrl}
                    alt={`Question ${currentIdx + 1}`}
                    className="w-full max-w-full max-h-64 rounded-xl object-contain bg-white/90 border border-slate-200/70"
                  />
                )}

                <h2 className="wrap-anywhere" style={bodyStyle}>
                  {currentQuestion.text}
                </h2>

                {currentQuestion.type === 'truths_lie' && (
                  <p className="text-sm font-semibold opacity-90">
                    Pick the lie.
                  </p>
                )}

                {currentQuestion.type === 'short' ? (
                  <input
                    type="text"
                    value={answers[currentQuestion.id]?.text || ''}
                    onChange={(e) => handleShortTextChange(currentQuestion.id, e.target.value)}
                    placeholder="Type your answer..."
                    aria-label="Your answer"
                    className="w-full px-4 py-3.5 min-h-[52px] text-base bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                ) : (
                  <div className="space-y-3">
                    {currentQuestion.publicOptions.map((opt) => {
                      const selected =
                        answers[currentQuestion.id]?.selectedOptionIds.includes(opt.id) || false;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectOption(currentQuestion, opt.id)}
                          aria-pressed={selected}
                          className={`w-full text-left px-4 py-4 min-h-[56px] rounded-xl border font-medium flex items-center gap-3.5 transition-all active:scale-[0.995] ${
                            selected ? 'border-transparent shadow-sm' : optionIdleClass
                          }`}
                          style={
                            selected
                              ? {
                                  ...optionIdleStyle,
                                  backgroundColor: buttonColor,
                                  color: buttonTextColor,
                                }
                              : optionIdleStyle
                          }
                        >
                          <span
                            className={`w-5 h-5 ${
                              currentQuestion.type === 'multiple' ? 'rounded-md' : 'rounded-full'
                            } border flex items-center justify-center shrink-0 ${
                              selected ? 'border-current bg-white/20' : 'border-slate-400'
                            }`}
                          >
                            {selected && <CheckCircle2 className="w-4 h-4" />}
                          </span>
                          <span className="flex-1 wrap-anywhere">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-4 wrap-anywhere"
                  >
                    {submitError}
                  </div>
                )}

                <div
                  className="pt-4 border-t flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3"
                  style={dividerStyle}
                >
                  {currentIdx < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={handleAdvanceForward}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold rounded-xl transition-transform active:scale-[0.99] hover:opacity-95"
                      style={{
                        backgroundColor: buttonColor,
                        color: buttonTextColor,
                        fontFamily: fontFamilyCss,
                      }}
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAdvanceForward}
                      disabled={submitting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold rounded-xl disabled:opacity-60 transition-transform active:scale-[0.99] hover:opacity-95"
                      style={{
                        backgroundColor: buttonColor,
                        color: buttonTextColor,
                        fontFamily: fontFamilyCss,
                      }}
                    >
                      {submitting ? <InlineSpinner /> : <Send className="w-4 h-4" />}
                      {submitting ? 'Submitting...' : 'Submit Quiz'}
                    </button>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* STAGE: RESULT / THANK YOU */}
        {stage === 'result' && result && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className={`rounded-2xl border p-5 sm:p-8 space-y-6 relative overflow-hidden ${cardSurfaceClass}`}
            style={cardSurfaceStyle}
          >
            {/* Celebration Particles for Passing */}
            {result.showScoreImmediately && result.passed && (
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden"
                aria-hidden="true"
              >
                {[12, 24, 38, 50, 64, 76, 88].map((leftPct, i) => (
                  <motion.span
                    key={leftPct}
                    initial={{ y: -12, opacity: 0, scale: 0.5 }}
                    animate={{
                      y: [0, 56, 84],
                      opacity: [0, 1, 0],
                      scale: [0.6, 1.15, 0.8],
                      rotate: [0, i % 2 === 0 ? 140 : -140],
                    }}
                    transition={{
                      duration: 1.5,
                      delay: i * 0.08,
                      ease: 'easeOut',
                    }}
                    className="absolute w-2.5 h-2.5 rounded-full"
                    style={{
                      left: `${leftPct}%`,
                      backgroundColor: i % 2 === 0 ? accentColor : '#10B981',
                    }}
                  />
                ))}
              </div>
            )}

            <div className="text-center space-y-3 relative z-10">
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-sm"
                style={{ backgroundColor: buttonColor, color: buttonTextColor }}
              >
                {result.showScoreImmediately && result.passed ? (
                  <Award className="w-7 h-7" />
                ) : (
                  <CheckCircle2 className="w-7 h-7" />
                )}
              </motion.div>

              {result.showScoreImmediately && result.passed && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  Passed
                </div>
              )}

              <h1 className="wrap-anywhere" style={{ ...titleStyle, textAlign: 'center' }}>
                {result.thankYouMessage}
              </h1>
              {result.resultMessage && (
                <p
                  className="opacity-90 max-w-md mx-auto wrap-anywhere"
                  style={{ ...bodyStyle, textAlign: 'center' }}
                >
                  {result.resultMessage}
                </p>
              )}
              {result.pendingGrading && (
                <p className="text-xs leading-relaxed opacity-75 max-w-md mx-auto pt-1 wrap-anywhere">
                  Your submission has been recorded and will be graded by the organizer.
                </p>
              )}
            </div>

            {result.showScoreImmediately && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 items-stretch"
                style={{ fontFamily: fontFamilyCss }}
              >
                <div
                  className={`h-full rounded-xl border p-4 flex flex-col items-center justify-center text-center ${
                    isLightText
                      ? 'bg-white/10 text-white'
                      : 'bg-slate-50/90 text-slate-900'
                  }`}
                  style={{ borderColor: dividerStyle.borderColor }}
                >
                  <p className="text-xs font-medium opacity-75">Score</p>
                  <p
                    className="text-xl sm:text-2xl font-bold tabular-nums leading-tight mt-1.5"
                    style={{
                      color:
                        isLightText !== isDarkBackground(accentColor)
                          ? accentColor
                          : undefined,
                    }}
                  >
                    {result.score} / {result.totalPoints}
                  </p>
                </div>

                <div
                  className={`h-full rounded-xl border p-4 flex flex-col items-center justify-center text-center ${
                    isLightText
                      ? 'bg-white/10 text-white'
                      : 'bg-slate-50/90 text-slate-900'
                  }`}
                  style={{ borderColor: dividerStyle.borderColor }}
                >
                  <p className="text-xs font-medium opacity-75">Percentage</p>
                  <p
                    className="text-xl sm:text-2xl font-bold tabular-nums leading-tight mt-1.5"
                    style={{
                      color:
                        isLightText !== isDarkBackground(accentColor)
                          ? accentColor
                          : undefined,
                    }}
                  >
                    {animatedPercent}%
                  </p>
                </div>

                <div
                  className={`h-full rounded-xl border p-4 flex flex-col items-center justify-center text-center ${
                    isLightText
                      ? 'bg-white/10 text-white'
                      : 'bg-slate-50/90 text-slate-900'
                  }`}
                  style={{ borderColor: dividerStyle.borderColor }}
                >
                  <p className="text-xs font-medium opacity-75">Status</p>
                  <span
                    className={`mt-1.5 inline-flex items-center justify-center px-3 py-1 rounded-full text-sm sm:text-base font-bold leading-tight ${
                      result.passed
                        ? isLightText
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : isLightText
                        ? 'bg-red-500/20 text-red-300 border border-red-400/35'
                        : 'bg-red-100 text-red-800 border border-red-200'
                    }`}
                  >
                    {result.passed ? 'Passed' : 'Failed'}
                  </span>
                </div>

                <div
                  className={`h-full rounded-xl border p-4 flex flex-col items-center justify-center text-center ${
                    isLightText
                      ? 'bg-white/10 text-white'
                      : 'bg-slate-50/90 text-slate-900'
                  }`}
                  style={{ borderColor: dividerStyle.borderColor }}
                >
                  <p className="text-xs font-medium opacity-75">Time</p>
                  <p className="text-xl sm:text-2xl font-bold tabular-nums leading-tight mt-1.5">
                    {formatDuration(result.durationSeconds || 0)}
                  </p>
                </div>
              </motion.div>
            )}

            {/* Automatic Certificate Section */}
            {quiz.certificateEnabled && (() => {
              const certId = generateCertificateId(quiz.id, result.responseId);
              const certTypes = quiz.certificateTypes || [];
              const hasTopNRules = certTypes.some((t) => t.rule.kind === 'top_n');
              const requiresGradingToKnow =
                certTypes.length > 0
                  ? certTypes.some(
                      (t) =>
                        t.rule.kind === 'passed' ||
                        t.rule.kind === 'min_score' ||
                        t.rule.kind === 'min_percent' ||
                        t.rule.kind === 'top_n'
                    )
                  : (quiz.certificateRule || 'passed') === 'passed';
              const releaseBlocked =
                !result.isPreview &&
                (quiz.certificatesReleased === false ||
                  (hasTopNRules && quiz.certificatesReleased !== true));

              const emailField = formFields.find((f) => f.type === 'email' || f.key === 'email');
              const effectiveEmail =
                result.email ||
                respondentDetails.email ||
                (emailField ? respondentDetails[emailField.key] : '') ||
                '';

              const plan = resolveResponseCertificatePlan(
                quiz,
                {
                  score: result.score ?? 0,
                  totalPoints: result.totalPoints ?? 0,
                  percentage: result.percentage ?? 0,
                  passed: Boolean(result.passed),
                  rank: result.rank ?? 1,
                  respondentDetails,
                  email: effectiveEmail,
                  certificateTypeId: result.certificateTypeId,
                  pendingGrading: result.pendingGrading,
                },
                formFields
              );

              const isPendingCert =
                !result.isPreview &&
                (releaseBlocked || (Boolean(result.pendingGrading) && requiresGradingToKnow));

              if (!plan.eligible && !isPendingCert) {
                return null;
              }

              const certDesign = plan.design;
              const effectiveTemplateUrl = plan.templateUrl;
              const certNamePos = plan.namePos;
              const certElements = plan.elements;
              const certData: CertificateData = {
                studentName: extractStudentCertificateName(
                  respondentDetails,
                  effectiveEmail,
                  formFields
                ),
                quizTitle: quiz.title,
                scoreText: result.pendingGrading
                  ? 'Submitted'
                  : `${result.score ?? 0} / ${result.totalPoints ?? 0}`,
                percentText: result.pendingGrading ? 'Recorded' : `${result.percentage ?? 0}%`,
                rankText: result.pendingGrading ? 'Pending' : `#${result.rank ?? 1}`,
                dateText: formatCertificateDate(result.submittedAt || new Date()),
                certificateId: certId,
                organiserName: certDesign.organiserName,
                isPendingGrading: Boolean(result.pendingGrading),
              };

              if (isPendingCert) {
                return (
                  <div
                    className="pt-4 border-t text-left"
                    style={dividerStyle}
                  >
                    <div
                      className={`rounded-xl border p-4 flex items-start gap-3 ${
                        isLightText
                          ? 'bg-white/10 text-white'
                          : 'bg-slate-50/90 text-slate-800'
                      }`}
                      style={{ borderColor: dividerStyle.borderColor }}
                    >
                      <Award className="w-5 h-5 shrink-0 mt-0.5" style={{ color: accentColor }} />
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-sm">
                          {releaseBlocked
                            ? 'Certificates pending final ranks & owner release'
                            : 'Certificate pending grading'}
                        </p>
                        <p className="opacity-80 leading-relaxed">
                          {releaseBlocked
                            ? 'Certificates for this quiz will be available once the organizer grades submissions and turns on certificate release.'
                            : 'This quiz awards certificates after grading. Your organizer will review your submission and issue your certificate.'}{' '}
                          Reference ID: <span className="font-mono font-semibold">{certId}</span>.
                        </p>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18 }}
                  className="pt-5 border-t space-y-4 text-left"
                  style={dividerStyle}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Award className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                        <h2 className="text-base font-bold">
                          {plan.typeName || 'Your Certificate'}
                        </h2>
                      </div>
                      <p className="text-xs opacity-75">
                        Certificate ID:{' '}
                        <span className="font-mono font-semibold">{certId}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={downloadingCertPdf}
                      onClick={async () => {
                        setDownloadingCertPdf(true);
                        setCertDownloadNotice(null);
                        try {
                          const exportRes = await downloadCertificatePdf(
                            certDesign,
                            certData,
                            `${quiz.title}-${certData.studentName}-certificate`,
                            {
                              templateUrl: effectiveTemplateUrl,
                              namePos: certNamePos,
                              elements: certElements,
                            }
                          );
                          if (exportRes.skippedExternalImages.length > 0) {
                            setCertDownloadNotice(
                              `Note: ${exportRes.skippedExternalImages.join(', ')} could not be embedded in the PDF due to external image host restrictions.`
                            );
                          }
                        } catch (err) {
                          setCertDownloadNotice(
                            err instanceof Error
                              ? err.message
                              : 'Could not generate PDF right now.'
                          );
                        } finally {
                          setDownloadingCertPdf(false);
                        }
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl text-sm font-semibold shadow-sm transition-transform active:scale-[0.99] hover:opacity-95 disabled:opacity-60 shrink-0"
                      style={{
                        backgroundColor: buttonColor,
                        color: buttonTextColor,
                        fontFamily: fontFamilyCss,
                      }}
                    >
                      {downloadingCertPdf ? (
                        <InlineSpinner className="w-4 h-4" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      {downloadingCertPdf ? 'Generating PDF...' : 'Download PDF'}
                    </button>
                  </div>

                  <CertificatePreview
                    design={certDesign}
                    data={certData}
                    templateUrl={effectiveTemplateUrl}
                    namePos={certNamePos}
                    elements={certElements}
                    allowExpand
                  />

                  {certDownloadNotice && (
                    <p
                      role="status"
                      className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
                    >
                      {certDownloadNotice}
                    </p>
                  )}
                </motion.div>
              );
            })()}

            {/* End-of-Quiz Inline Feedback Section (Section F) */}
            {quiz.feedbackConfig?.enabled && feedbackQuestions.length > 0 && (
              <div className="pt-4 border-t space-y-4" style={dividerStyle}>
                {feedbackSubmitted ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 flex items-center gap-3 text-left">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">Thank you for your feedback!</p>
                      <p className="text-xs text-emerald-800">
                        Your feedback has been recorded for the organizer.
                      </p>
                    </div>
                  </div>
                ) : !feedbackOpen ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-left">
                      <p className="text-sm font-semibold">
                        {quiz.feedbackConfig.heading || 'Share your feedback'}
                      </p>
                      {quiz.feedbackConfig.intro && (
                        <p className="text-xs opacity-80 wrap-anywhere">
                          {quiz.feedbackConfig.intro}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeedbackOpen(true)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl text-sm font-semibold transition-transform active:scale-[0.99] hover:opacity-95 shrink-0"
                      style={{
                        backgroundColor: buttonColor,
                        color: buttonTextColor,
                        fontFamily: fontFamilyCss,
                      }}
                    >
                      <MessageSquare className="w-4 h-4" />
                      Share your feedback
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitFeedback} noValidate className="space-y-5 text-left">
                    <div className="space-y-1">
                      <h2 className="text-lg font-bold wrap-anywhere">
                        {quiz.feedbackConfig.heading || 'Share your feedback'}
                      </h2>
                      {quiz.feedbackConfig.intro && (
                        <p className="opacity-85 wrap-anywhere" style={bodyStyle}>
                          {quiz.feedbackConfig.intro}
                        </p>
                      )}
                    </div>

                    <div className="space-y-4">
                      {feedbackQuestions.map((fq, idx) => {
                        const ansVal = feedbackAnswers[fq.id];
                        const err = feedbackErrors[fq.id];
                        return (
                          <div key={fq.id} className="space-y-2">
                            <label className="block font-medium wrap-anywhere" style={bodyStyle}>
                              {idx + 1}. {fq.text}
                              {fq.required && (
                                <span className="text-red-500 ml-1" aria-hidden="true">
                                  *
                                </span>
                              )}
                            </label>

                            {fq.type === 'rating' && (
                              <div className="flex flex-wrap items-center gap-2">
                                {[1, 2, 3, 4, 5].map((starVal) => {
                                  const currentRating = Number(ansVal || 0);
                                  const filled = starVal <= currentRating;
                                  return (
                                    <button
                                      key={starVal}
                                      type="button"
                                      onClick={() =>
                                        setFeedbackAnswers((prev) => ({
                                          ...prev,
                                          [fq.id]: starVal,
                                        }))
                                      }
                                      aria-label={`Rate ${starVal} out of 5 stars`}
                                      aria-pressed={currentRating === starVal}
                                      className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-colors ${
                                        filled
                                          ? 'border-transparent shadow-xs'
                                          : optionIdleClass
                                      }`}
                                      style={
                                        filled
                                          ? {
                                              backgroundColor: accentColor,
                                              color: '#FFFFFF',
                                            }
                                          : undefined
                                      }
                                    >
                                      <Star
                                        className={`w-5 h-5 ${filled ? 'fill-current' : ''}`}
                                      />
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {fq.type === 'short' && (
                              <input
                                type="text"
                                value={String(ansVal || '')}
                                onChange={(e) =>
                                  setFeedbackAnswers((prev) => ({
                                    ...prev,
                                    [fq.id]: e.target.value,
                                  }))
                                }
                                placeholder="Write a short response..."
                                className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                              />
                            )}

                            {fq.type === 'long' && (
                              <textarea
                                rows={3}
                                value={String(ansVal || '')}
                                onChange={(e) =>
                                  setFeedbackAnswers((prev) => ({
                                    ...prev,
                                    [fq.id]: e.target.value,
                                  }))
                                }
                                placeholder="Write your feedback..."
                                className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                              />
                            )}

                            {fq.type === 'yesno' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {['Yes', 'No'].map((yn) => {
                                  const selected = ansVal === yn;
                                  return (
                                    <button
                                      key={yn}
                                      type="button"
                                      onClick={() =>
                                        setFeedbackAnswers((prev) => ({
                                          ...prev,
                                          [fq.id]: yn,
                                        }))
                                      }
                                      aria-pressed={selected}
                                      className={`w-full px-4 py-3 min-h-[44px] rounded-xl border text-sm font-medium transition-colors ${
                                        selected ? 'border-transparent shadow-xs' : optionIdleClass
                                      }`}
                                      style={
                                        selected
                                          ? {
                                              backgroundColor: buttonColor,
                                              color: buttonTextColor,
                                            }
                                          : undefined
                                      }
                                    >
                                      {yn}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {fq.type === 'choice' && (
                              <div className="space-y-2">
                                {fq.options.map((opt) => {
                                  const selected = ansVal === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        setFeedbackAnswers((prev) => ({
                                          ...prev,
                                          [fq.id]: opt,
                                        }))
                                      }
                                      aria-pressed={selected}
                                      className={`w-full text-left px-4 py-3 min-h-[46px] rounded-xl border text-sm font-medium flex items-center gap-3 transition-colors ${
                                        selected ? 'border-transparent shadow-xs' : optionIdleClass
                                      }`}
                                      style={
                                        selected
                                          ? {
                                              backgroundColor: buttonColor,
                                              color: buttonTextColor,
                                            }
                                          : undefined
                                      }
                                    >
                                      <span
                                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                          selected ? 'border-current bg-white/20' : 'border-slate-400'
                                        }`}
                                      >
                                        {selected && <CheckCircle2 className="w-3.5 h-3.5" />}
                                      </span>
                                      <span className="flex-1 wrap-anywhere">{opt}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {err && (
                              <p role="alert" className="text-xs font-medium text-red-500">
                                {err}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {feedbackSubmitError && (
                      <div
                        role="alert"
                        className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5 wrap-anywhere"
                      >
                        {feedbackSubmitError}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setFeedbackOpen(false)}
                        className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white/90 text-slate-800 text-sm font-medium hover:bg-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingFeedback}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold disabled:opacity-60 hover:opacity-95"
                        style={{
                          backgroundColor: buttonColor,
                          color: buttonTextColor,
                          fontFamily: fontFamilyCss,
                        }}
                      >
                        {submittingFeedback ? <InlineSpinner /> : <Send className="w-4 h-4" />}
                        {submittingFeedback ? 'Sending...' : 'Submit Feedback'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {result.showAnswersAfterSubmit && result.answerReview && (
              <div className="space-y-3 pt-4 border-t text-left" style={dividerStyle}>
                <h2 className="text-sm font-semibold">Answer Review</h2>
                <div className="space-y-3">
                  {result.answerReview.map((item, idx) => (
                    <div
                      key={item.questionId}
                      className="bg-white text-slate-900 border border-slate-200 rounded-xl p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium wrap-anywhere">
                          <span className="font-mono text-xs text-slate-500 mr-1.5">
                            Q{idx + 1}.
                          </span>
                          {item.questionText}
                        </p>
                        {item.isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                            +{item.pointsAwarded}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 shrink-0">
                            <XCircle className="w-4 h-4" />
                            {item.pointsAwarded}
                          </span>
                        )}
                      </div>
                      <div className="text-xs space-y-1 text-slate-600 wrap-anywhere">
                        <p>
                          Your answer:{' '}
                          <span className="font-medium text-slate-900">{item.userAnswerText}</span>
                          {item.questionType === 'truths_lie' && (
                            <span
                              className={`ml-1.5 font-semibold ${
                                item.isCorrect ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              ({item.isCorrect ? 'Picked the lie' : 'Picked a truth'})
                            </span>
                          )}
                        </p>
                        {!item.isCorrect && (
                          <p>
                            {item.questionType === 'truths_lie' ? 'The lie:' : 'Correct answer:'}{' '}
                            <span className="font-medium text-emerald-700">
                              {item.correctAnswerText}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {quiz.showOrganisers && validOrganisers.length > 0 && (
              <div className="pt-5 border-t space-y-4 text-left" style={dividerStyle}>
                <h2 className="text-base font-bold">Organisers</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {validOrganisers.map((org, idx) => {
                    const trimmedEmail = org.email.trim();
                    const trimmedPhone = org.phone.trim();
                    const hasLinkedIn = isValidHttpsUrl(org.linkedinUrl, false);
                    const hasEmail = Boolean(trimmedEmail) && isValidEmail(trimmedEmail);
                    const hasPhone = Boolean(trimmedPhone) && isValidPhone(trimmedPhone);
                    const sanitizedTel = trimmedPhone.replace(/(?!^\+)[^\d]/g, '');

                    return (
                      <div
                        key={`${org.name}-${idx}`}
                        className="rounded-xl bg-white/90 text-slate-900 border border-slate-200/90 p-4 flex flex-col justify-between gap-3 shadow-xs min-w-0"
                      >
                        <div className="space-y-2.5 min-w-0">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <OrganiserAvatar
                              name={org.name}
                              photoUrl={org.photoUrl}
                              accentColor={accentColor}
                              buttonTextColor={buttonTextColor}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900 wrap-anywhere">
                                {org.name}
                              </p>
                              {org.role.trim() && (
                                <p className="text-xs text-slate-600 mt-0.5 wrap-anywhere">
                                  {org.role}
                                </p>
                              )}
                            </div>
                          </div>

                          {(hasEmail || hasPhone) && (
                            <div className="space-y-1 text-xs text-slate-700">
                              {hasEmail && (
                                <p className="wrap-anywhere">
                                  <span className="font-medium text-slate-500">Email:</span>{' '}
                                  <span>{trimmedEmail}</span>
                                </p>
                              )}
                              {hasPhone && (
                                <p className="wrap-anywhere">
                                  <span className="font-medium text-slate-500">Phone:</span>{' '}
                                  <span className="tabular-nums">{trimmedPhone}</span>
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {(hasEmail || hasPhone || hasLinkedIn) && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {hasEmail && (
                              <a
                                href={`mailto:${trimmedEmail}`}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 active:scale-[0.98] transition-all"
                              >
                                <Mail className="w-3.5 h-3.5 shrink-0" />
                                Email
                              </a>
                            )}
                            {hasPhone && (
                              <a
                                href={`tel:${sanitizedTel}`}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 active:scale-[0.98] transition-all"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                Call
                              </a>
                            )}
                            {hasLinkedIn && (
                              <a
                                href={org.linkedinUrl.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 active:scale-[0.98] transition-all"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                LinkedIn
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {validWhatsappUrl && (
                  <a
                    href={validWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold shadow-sm transition-transform active:scale-[0.99] hover:opacity-95"
                    style={{
                      backgroundColor: buttonColor,
                      color: buttonTextColor,
                      fontFamily: fontFamilyCss,
                    }}
                  >
                    <MessageSquare className="w-4 h-4" />
                    Join the WhatsApp group
                  </a>
                )}
              </div>
            )}
          </motion.div>
        )}
      </main>
    </div>
  );
};
