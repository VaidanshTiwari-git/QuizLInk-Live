import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronRight,
  Eye,
  Lock,
  PauseCircle,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useAuth } from '../firebase/authContext';
import {
  getOwnerPreviewQuiz,
  getPublicQuizBySlug,
  gradePreviewLocally,
  lockQuizQuestionStep,
  submitQuizToCloudFunction,
} from '../firebase/quizService';
import {
  EditableQuestion,
  FormFieldDoc,
  QuestionDoc,
  QuizDoc,
  StudentAnswerDraft,
  SubmissionResult,
} from '../types/quiz';
import { generateId, hashAccessCode, shuffleWithSeed } from '../utils/crypto';
import {
  formatClock,
  formatDateTime,
  formatDuration,
  getReadableTextColor,
  isDarkBackground,
  isValidEmail,
  isValidPhone,
  normalizeImageUrl,
  parseUserAgent,
} from '../utils/format';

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

export const PublicQuizPage: React.FC<{ isPreviewRoute?: boolean }> = ({
  isPreviewRoute = false,
}) => {
  const { slug, quizId: paramQuizId } = useParams<{ slug?: string; quizId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isPreview = isPreviewRoute || searchParams.get('preview') === '1';
  const { user, loading: authLoading } = useAuth();

  const [stage, setStage] = useState<Stage>('loading');
  const [unavailableTitle, setUnavailableTitle] = useState('Quiz not available');
  const [unavailableMsg, setUnavailableMsg] = useState(
    'This quiz link could not be found or is no longer active.'
  );

  const [quiz, setQuiz] = useState<QuizDoc | null>(null);
  const [rawQuestions, setRawQuestions] = useState<(QuestionDoc | EditableQuestion)[]>([]);
  const [formFields, setFormFields] = useState<FormFieldDoc[]>([]);

  // Background image load failure guard
  const [bgImgFailed, setBgImgFailed] = useState(false);

  // Access code gate
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [verifiedAccessCode, setVerifiedAccessCode] = useState('');
  const [accessCodeError, setAccessCodeError] = useState<string | null>(null);

  // Entry form
  const [respondentDetails, setRespondentDetails] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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
  const submittedOnceRef = useRef(false);
  const answersRef = useRef<Record<string, StudentAnswerDraft>>(answers);
  const pendingLocksRef = useRef<Set<Promise<void>>>(new Set());

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    setBgImgFailed(false);
  }, [quiz?.theme.backgroundImageUrl]);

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
          navigate(`/q/${loaded.redirectToSlug}`, { replace: true });
          return;
        }

        const q = loaded.quiz;
        setQuiz(q);
        setRawQuestions(loaded.questions);
        setFormFields(loaded.formFields);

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
      // Wait for any in-flight forward-step locks from earlier questions to settle first
      if (pendingLocksRef.current.size > 0) {
        await Promise.allSettled(Array.from(pendingLocksRef.current));
      }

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
      const res = await submitQuizToCloudFunction({
        quizId: quiz.id,
        accessCode: verifiedAccessCode,
        sessionId,
        startedAtMs,
        tabSwitchCount,
        deviceInfo,
        respondentDetails,
        answers: latestAnswers,
      });

      sessionStorage.removeItem(`quizlink_session_${quiz.id}`);
      setResult(res);
      setStage('result');
    } catch (err: unknown) {
      submittedOnceRef.current = false;
      const errObj = err as { code?: string; message?: string };
      const rawMsg = (errObj?.message || '').trim();
      const lowerMsg = rawMsg.toLowerCase();

      if (
        errObj?.code === 'functions/not-found' ||
        lowerMsg.includes('not-found') ||
        lowerMsg.includes('failed to fetch') ||
        lowerMsg.includes('network')
      ) {
        setSubmitError(
          'Live grading Cloud Function (submitQuizResponse) is not deployed on this Firebase project yet. Deploy functions with "firebase deploy --only functions", or use Preview mode as the organizer.'
        );
      } else if (
        errObj?.code === 'functions/internal' ||
        lowerMsg === 'internal' ||
        lowerMsg.startsWith('internal')
      ) {
        setSubmitError('Something went wrong while submitting. Please tap Submit again.');
      } else {
        setSubmitError(rawMsg || 'Something went wrong while submitting. Please tap Submit again.');
      }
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

    const currentAns = answersRef.current[qId] || { selectedOptionIds: [], text: '' };

    // Lock current question permanently
    setLockedQuestionIds((prev) => (prev.includes(qId) ? prev : [...prev, qId]));

    if (!isPreview) {
      const lockPromise = lockQuizQuestionStep({
        quizId: quiz.id,
        sessionId,
        questionId: qId,
        answer: currentAns,
      })
        .catch(() => {
          // Final submit grades and enforces all answers safely
        })
        .finally(() => {
          pendingLocksRef.current.delete(lockPromise);
        });
      pendingLocksRef.current.add(lockPromise);
    }

    setCurrentIdx((i) => i + 1);
  }, [quiz, currentQuestion, submitting, currentIdx, questions.length, isPreview, sessionId, handleSubmitFinal]);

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

  const handleStartQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentChecked) return;

    const errors: Record<string, string> = {};
    for (const f of formFields) {
      const val = (respondentDetails[f.key] || '').trim();
      if ((f.required || f.type === 'email') && !val) {
        errors[f.key] = `${f.label} is required.`;
        continue;
      }
      if (f.type === 'email' && !isValidEmail(val)) {
        errors[f.key] = 'Please enter a valid email address.';
      } else if (f.type === 'phone' && val && !isValidPhone(val)) {
        errors[f.key] = 'Enter 7 to 15 digits (optional + prefix).';
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setStartedAtMs(Date.now());
    setCurrentIdx(0);
    setLockedQuestionIds([]);
    setStage('quiz');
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

  if (stage === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <FullPageSpinner label="Loading quiz..." />
      </div>
    );
  }

  if (stage === 'unavailable' || !quiz) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            {unavailableTitle.toLowerCase().includes('paused') ? (
              <PauseCircle className="w-6 h-6 text-amber-600" />
            ) : (
              <AlertCircle className="w-6 h-6 text-slate-600" />
            )}
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">{unavailableTitle}</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{unavailableMsg}</p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            Go to QuizLink
          </Link>
        </div>
      </div>
    );
  }

  const primaryColor = quiz.theme.primary || '#1E293B';
  const primaryTextColor = quiz.theme.buttonTextColor || getReadableTextColor(primaryColor);
  const bgColor = quiz.theme.background || '#F8FAFC';
  const normalizedBgImg = normalizeImageUrl(quiz.theme.backgroundImageUrl || '');
  const hasBgImg = Boolean(normalizedBgImg && !bgImgFailed);

  const textColor =
    quiz.theme.textColor || (isDarkBackground(bgColor) || hasBgImg ? '#F8FAFC' : '#0F172A');
  const isLightText = !isDarkBackground(textColor);
  const cardStyle = quiz.theme.cardStyle || 'solid';

  const cardSurfaceClass =
    cardStyle === 'glass'
      ? isLightText
        ? 'bg-slate-900/75 backdrop-blur-md border-white/20 shadow-xl'
        : 'bg-white/85 backdrop-blur-md border-white/60 shadow-xl'
      : cardStyle === 'minimal'
      ? isLightText
        ? 'bg-slate-900/35 border-white/15'
        : hasBgImg
        ? 'bg-white/95 border-slate-200/80 shadow-md'
        : 'bg-transparent border-slate-300/60'
      : isLightText
      ? 'bg-slate-900 border-slate-800 shadow-lg'
      : 'bg-white border-slate-200 shadow-sm';

  const optionIdleClass = isLightText
    ? 'bg-slate-800/80 border-slate-700 text-white hover:border-slate-500'
    : 'bg-white border-slate-300 text-slate-900 hover:border-slate-500';

  const dividerClass = isLightText ? 'border-white/15' : 'border-slate-200/80';

  return (
    <div
      className="min-h-screen relative flex flex-col transition-colors"
      style={{ backgroundColor: bgColor }}
    >
      {/* Optional Background Image + Dark Readability Scrim */}
      {hasBgImg && (
        <>
          <img
            src={normalizedBgImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBgImgFailed(true)}
            className="fixed inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
          <div
            className="fixed inset-0 bg-slate-950/60 pointer-events-none"
            aria-hidden="true"
          />
        </>
      )}

      {isPreview && (
        <div className="relative z-20 bg-slate-900 text-white px-4 py-2.5 text-xs flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 font-medium">
            <Eye className="w-4 h-4" />
            Preview Mode — Responses are not saved
          </span>
          <Link to={`/quiz/${quiz.id}/edit`} className="underline hover:text-slate-200">
            Return to Builder
          </Link>
        </div>
      )}

      <main className="relative z-10 flex-1 max-w-2xl w-full mx-auto px-4 py-6 sm:py-10 space-y-5">
        {/* Quiz Brand Header (Banner + Logo) */}
        {(quiz.theme.bannerUrl || quiz.theme.logoUrl) && stage !== 'result' && (
          <div
            className={`rounded-2xl border overflow-hidden ${cardSurfaceClass}`}
            style={{ color: textColor }}
          >
            {quiz.theme.bannerUrl && (
              <SafeImage
                src={quiz.theme.bannerUrl}
                alt={`${quiz.title} banner`}
                className="w-full h-36 sm:h-48 object-cover"
              />
            )}
            {quiz.theme.logoUrl && (
              <div className="p-4 flex items-center gap-3">
                <SafeImage
                  src={quiz.theme.logoUrl}
                  alt={`${quiz.title} logo`}
                  className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                />
                <span className="font-display font-bold text-lg truncate">{quiz.title}</span>
              </div>
            )}
          </div>
        )}

        {/* STAGE: ACCESS CODE */}
        {stage === 'access_code' && (
          <form
            onSubmit={handleVerifyAccessCode}
            className={`rounded-2xl border p-6 sm:p-8 space-y-5 ${cardSurfaceClass}`}
            style={{ color: textColor }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: primaryColor, color: primaryTextColor }}
              >
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold">{quiz.title}</h1>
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
                className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
              >
                {accessCodeError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 min-h-[48px] rounded-xl text-sm font-semibold transition-transform active:scale-[0.99] hover:opacity-95"
              style={{ backgroundColor: primaryColor, color: primaryTextColor }}
            >
              Continue
            </button>
          </form>
        )}

        {/* STAGE: ENTRY / START SCREEN */}
        {stage === 'entry' && (
          <motion.form
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            onSubmit={handleStartQuiz}
            noValidate
            className={`rounded-2xl border p-6 sm:p-8 space-y-6 ${cardSurfaceClass}`}
            style={{ color: textColor }}
          >
            <div className={`space-y-3 border-b pb-5 ${dividerClass}`}>
              {quiz.theme.welcomeCoverUrl && (
                <SafeImage
                  src={quiz.theme.welcomeCoverUrl}
                  alt={`${quiz.title} cover`}
                  className="w-full max-h-56 object-cover rounded-xl mb-1"
                />
              )}
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
                {quiz.title}
              </h1>
              {quiz.description && (
                <p className="text-sm leading-relaxed opacity-85">{quiz.description}</p>
              )}
              {quiz.welcomeMessage && (
                <p className="text-sm leading-relaxed opacity-85">{quiz.welcomeMessage}</p>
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
                          setRespondentDetails((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-3.5 py-3 min-h-[48px] text-sm bg-white text-slate-900 border border-slate-300 rounded-xl"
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
                          setRespondentDetails((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-3.5 py-3 min-h-[48px] text-sm bg-white text-slate-900 border border-slate-300 rounded-xl"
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
                          setRespondentDetails((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-3.5 py-3 min-h-[48px] text-sm bg-white text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                      />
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

            {/* Privacy Notice & Consent */}
            <div className="rounded-xl bg-slate-100/95 text-slate-800 p-4 space-y-3 text-xs leading-relaxed">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Privacy Notice</p>
                  <p className="mt-0.5">
                    The details entered above and your quiz answers are collected and visible only to
                    the quiz organizer. Once you press Next on a question, your answer is locked and
                    cannot be changed.
                  </p>
                </div>
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 mt-0.5 shrink-0"
                />
                <span className="text-sm font-medium text-slate-900">
                  I agree that my details will be stored by the quiz organizer.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={!consentChecked || questions.length === 0}
              className="w-full py-3.5 min-h-[50px] rounded-xl text-base font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-transform active:scale-[0.99] hover:opacity-95"
              style={{ backgroundColor: primaryColor, color: primaryTextColor }}
            >
              Start Quiz
            </button>
          </motion.form>
        )}

        {/* STAGE: FORWARD-ONLY QUIZ TAKING */}
        {stage === 'quiz' && currentQuestion && (
          <div className="space-y-4">
            {/* Progress & Countdown Ring Header */}
            <div
              className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${cardSurfaceClass}`}
              style={{ color: textColor }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold uppercase tracking-wider opacity-75">
                    Progress
                  </span>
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
                  style={{ backgroundColor: primaryColor }}
                />
              </div>
            </div>

            {/* Animated Question Card (Forward-only: no Previous, no Palette, no Review) */}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuestion.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className={`rounded-2xl border p-6 sm:p-8 space-y-5 ${cardSurfaceClass}`}
                style={{ color: textColor }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium opacity-75">
                    {currentQuestion.type === 'multiple'
                      ? 'Select all that apply'
                      : currentQuestion.type === 'short'
                      ? 'Short text answer'
                      : 'Select one option'}
                  </span>
                  <div className="flex items-center gap-3 tabular-nums">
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
                    className="w-full max-h-64 rounded-xl object-contain bg-white/90 border border-slate-200/70"
                  />
                )}

                <h2 className="font-display text-lg sm:text-xl font-semibold leading-snug">
                  {currentQuestion.text}
                </h2>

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
                          className={`w-full text-left px-4 py-4 min-h-[56px] rounded-xl border text-sm sm:text-base font-medium flex items-center gap-3.5 transition-all active:scale-[0.995] ${
                            selected ? 'border-transparent shadow-sm' : optionIdleClass
                          }`}
                          style={
                            selected
                              ? { backgroundColor: primaryColor, color: primaryTextColor }
                              : undefined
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
                          <span className="flex-1 leading-snug">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-4"
                  >
                    {submitError}
                  </div>
                )}

                <div className={`pt-4 border-t flex items-center justify-end gap-3 ${dividerClass}`}>
                  {currentIdx < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={handleAdvanceForward}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold rounded-xl transition-transform active:scale-[0.99] hover:opacity-95"
                      style={{ backgroundColor: primaryColor, color: primaryTextColor }}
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
                      style={{ backgroundColor: primaryColor, color: primaryTextColor }}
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
            className={`rounded-2xl border p-6 sm:p-8 space-y-6 relative overflow-hidden ${cardSurfaceClass}`}
            style={{ color: textColor }}
          >
            {/* Celebration Particles for Passing */}
            {result.showScoreImmediately && result.passed && (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden" aria-hidden="true">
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
                      backgroundColor: i % 2 === 0 ? primaryColor : '#10B981',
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
                style={{ backgroundColor: primaryColor, color: primaryTextColor }}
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

              <h1 className="font-display text-2xl sm:text-3xl font-bold">
                {result.thankYouMessage}
              </h1>
              {result.resultMessage && (
                <p className="text-sm leading-relaxed opacity-85 max-w-md mx-auto">
                  {result.resultMessage}
                </p>
              )}
            </div>

            {result.showScoreImmediately && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="bg-slate-50 text-slate-900 border border-slate-200 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center"
              >
                <div>
                  <p className="text-xs text-slate-500">Score</p>
                  <p className="text-xl font-bold tabular-nums">
                    {result.score} / {result.totalPoints}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Percentage</p>
                  <p className="text-xl font-bold tabular-nums">{animatedPercent}%</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <p
                    className={`text-base font-bold mt-0.5 ${
                      result.passed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {result.passed ? 'Passed' : 'Failed'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Time</p>
                  <p className="text-base font-semibold tabular-nums mt-0.5">
                    {formatDuration(result.durationSeconds || 0)}
                  </p>
                </div>
              </motion.div>
            )}

            {result.showAnswersAfterSubmit && result.answerReview && (
              <div className={`space-y-3 pt-4 border-t ${dividerClass}`}>
                <h2 className="text-sm font-semibold">Answer Review</h2>
                <div className="space-y-3">
                  {result.answerReview.map((item, idx) => (
                    <div
                      key={item.questionId}
                      className="bg-white text-slate-900 border border-slate-200 rounded-xl p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium">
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
                      <div className="text-xs space-y-1 text-slate-600">
                        <p>
                          Your answer:{' '}
                          <span className="font-medium text-slate-900">{item.userAnswerText}</span>
                        </p>
                        {!item.isCorrect && (
                          <p>
                            Correct answer:{' '}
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
          </motion.div>
        )}
      </main>
    </div>
  );
};
