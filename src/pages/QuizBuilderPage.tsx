import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  Eye,
  EyeOff,
  Italic,
  MessageSquare,
  MoreVertical,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { ImageFieldControl } from '../components/ImageFieldControl';
import { Navbar } from '../components/Navbar';
import { DateTimeSplitInput, NumericInput } from '../components/NumericInput';
import { OwnerBackButton } from '../components/OwnerBackButton';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { SafeImage } from '../components/SafeImage';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../firebase/authContext';
import {
  DEFAULT_FEEDBACK_CONFIG,
  DEFAULT_PRIVACY_NOTICE,
  DEFAULT_THEME,
  deleteQuizCompletely,
  duplicateQuiz,
  getQuizBuilderData,
  MAX_ORGANISERS_COUNT,
  MAX_QUIZ_RULES_LENGTH,
  publishQuiz,
  saveQuizDraft,
  updateQuizStatus,
} from '../firebase/quizService';
import {
  EditableQuestion,
  FeedbackConfig,
  FeedbackQuestionDoc,
  FeedbackQuestionType,
  FormFieldDoc,
  FormFieldType,
  QuestionType,
  QuizCardStyle,
  QuizDoc,
  QuizFontFamily,
  QuizOrganiser,
  QuizTextAlign,
  QuizTheme,
} from '../types/quiz';
import { getVisitArtPalette } from '../utils/artBackground';
import { generateId, hashAccessCode } from '../utils/crypto';
import {
  fromDateTimeLocalValue,
  isDarkBackground,
  isSafeImageSource,
  isValidEmail,
  isValidHttpsUrl,
  isValidPhone,
  normalizeImageUrl,
  toDateTimeLocalValue,
} from '../utils/format';
import { FONT_FAMILY_OPTIONS, resolveQuizAppearance } from '../utils/quizTheme';
import {
  formatPublicQuizUrl,
  MIN_SLUG_LENGTH,
  sanitizeSlugInput,
  slugifyTitle,
} from '../utils/slug';

type BuilderTab = 'details' | 'questions' | 'formFields' | 'theme' | 'feedback' | 'settings';
type EditableOrganiser = QuizOrganiser & { localId: string };
const VALID_TABS: BuilderTab[] = [
  'details',
  'questions',
  'formFields',
  'theme',
  'feedback',
  'settings',
];

const SettingsSwitchRow: React.FC<{
  id: string;
  label: string;
  help: string;
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  note?: string;
}> = ({ id, label, help, checked, onChange, disabled = false, note }) => (
  <div className="py-4 flex items-start justify-between gap-4">
    <div className="space-y-0.5 min-w-0">
      <label
        htmlFor={id}
        className={`block text-sm font-medium ${
          disabled
            ? 'text-slate-600 dark:text-slate-400'
            : 'text-slate-900 dark:text-slate-100 cursor-pointer'
        }`}
      >
        {label}
      </label>
      <p className="text-xs text-slate-500 dark:text-slate-400">{help}</p>
      {note && (
        <p className="text-xs font-medium text-amber-700 dark:text-amber-300 pt-0.5">{note}</p>
      )}
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (!disabled && onChange) {
          onChange(!checked);
        }
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/40 ${
        disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'
      } ${checked ? 'bg-slate-900 dark:bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

export const QuizBuilderPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const tabParam = searchParams.get('tab') as BuilderTab | null;
  const activeTab: BuilderTab = tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'details';

  const setActiveTab = useCallback(
    (tab: BuilderTab) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (tab === 'details') next.delete('tab');
          else next.set('tab', tab);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const [quizMeta, setQuizMeta] = useState<QuizDoc | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [thankYouMessage, setThankYouMessage] = useState('');
  const [resultMessage, setResultMessage] = useState('');
  const [startAtStr, setStartAtStr] = useState('');
  const [endAtStr, setEndAtStr] = useState('');
  const [accessCodeHash, setAccessCodeHash] = useState('');
  const [newAccessCode, setNewAccessCode] = useState('');

  const [timeLimitMinutes, setTimeLimitMinutes] = useState(0);
  const [attemptLimitPerEmail, setAttemptLimitPerEmail] = useState(false);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [showScoreImmediately, setShowScoreImmediately] = useState(true);
  const [showAnswersAfterSubmit, setShowAnswersAfterSubmit] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [anonymizeLeaderboard, setAnonymizeLeaderboard] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState(DEFAULT_PRIVACY_NOTICE);
  const [quizRules, setQuizRules] = useState('');
  const [showQuizRules, setShowQuizRules] = useState(false);
  const rulesToggleManuallySetRef = useRef(false);
  const [showOrganisers, setShowOrganisers] = useState(false);
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState('');
  const [organisers, setOrganisers] = useState<EditableOrganiser[]>([]);
  const [passPercent, setPassPercent] = useState(50);
  const { mode } = useTheme();
  const [tabSwitchTracking, setTabSwitchTracking] = useState(false);
  const [theme, setTheme] = useState<QuizTheme>(DEFAULT_THEME);
  const [feedbackConfig, setFeedbackConfig] = useState<FeedbackConfig>(DEFAULT_FEEDBACK_CONFIG);

  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [formFields, setFormFields] = useState<FormFieldDoc[]>([]);
  const [feedbackQuestions, setFeedbackQuestions] = useState<FeedbackQuestionDoc[]>([]);

  const [showAccessCode, setShowAccessCode] = useState(false);
  const [showResetSettingsModal, setShowResetSettingsModal] = useState(false);
  const [showDeleteQuizModal, setShowDeleteQuizModal] = useState(false);
  const [duplicatingQuiz, setDuplicatingQuiz] = useState(false);
  const [copiedSettingsLink, setCopiedSettingsLink] = useState(false);

  // Custom form field creator
  const [customLabel, setCustomLabel] = useState('');
  const [customType, setCustomType] = useState<FormFieldType>('text');
  const [customRequired, setCustomRequired] = useState(false);
  const [customOptionsText, setCustomOptionsText] = useState('');

  // Autosave & image upload state
  const [isDirty, setIsDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [autosaveTick, setAutosaveTick] = useState(0);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const commitRegistryRef = useRef<Map<string, () => number | string>>(new Map());
  const initializedRef = useRef(false);
  const isUploadingImages = uploadingCount > 0;
  const previewPalette = useMemo(() => getVisitArtPalette(), []);
  const emptyTitleFallbackSlug = useMemo(() => slugifyTitle(''), []);

  const registerNumericCommit = useCallback(
    (key: string, fn: (() => number) | null) => {
      if (fn) {
        commitRegistryRef.current.set(key, fn);
      } else {
        commitRegistryRef.current.delete(key);
      }
    },
    []
  );

  const registerDateTimeCommit = useCallback(
    (key: string, fn: (() => string) | null) => {
      if (fn) {
        commitRegistryRef.current.set(key, fn);
      } else {
        commitRegistryRef.current.delete(key);
      }
    },
    []
  );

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

  const liveShortPreviewSlug = useMemo(() => {
    if (quizMeta?.slugCustomized && quizMeta.slug) {
      return quizMeta.slug;
    }
    const clean = sanitizeSlugInput(title);
    if (clean.length >= MIN_SLUG_LENGTH) {
      return slugifyTitle(title);
    }
    return quizMeta?.slug || emptyTitleFallbackSlug;
  }, [quizMeta?.slugCustomized, quizMeta?.slug, title, emptyTitleFallbackSlug]);
  const liveShortPreviewDisplayUrl = formatPublicQuizUrl(liveShortPreviewSlug, false);

  const handleUploadStateChange = useCallback((uploading: boolean) => {
    setUploadingCount((c) => Math.max(0, c + (uploading ? 1 : -1)));
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    if (!quizId) return;

    let cancelled = false;
    (async () => {
      try {
        const data = await getQuizBuilderData(quizId);
        if (cancelled) return;
        if (!data) {
          setLoadError('Quiz not found.');
          setLoading(false);
          return;
        }
        if (data.quiz.ownerId !== user.uid) {
          setLoadError('You do not have permission to edit this quiz.');
          setLoading(false);
          return;
        }

        setQuizMeta(data.quiz);
        setTitle(data.quiz.title);
        setDescription(data.quiz.description);
        setWelcomeMessage(data.quiz.welcomeMessage);
        setThankYouMessage(data.quiz.thankYouMessage);
        setResultMessage(data.quiz.resultMessage);
        setStartAtStr(toDateTimeLocalValue(data.quiz.startAt));
        setEndAtStr(toDateTimeLocalValue(data.quiz.endAt));
        setAccessCodeHash(data.quiz.accessCodeHash);
        setTimeLimitMinutes(data.quiz.timeLimitMinutes);
        setAttemptLimitPerEmail(data.quiz.attemptLimitPerEmail);
        setShuffleQuestions(data.quiz.shuffleQuestions);
        setShuffleOptions(data.quiz.shuffleOptions);
        setShowScoreImmediately(data.quiz.showScoreImmediately);
        setShowAnswersAfterSubmit(data.quiz.showAnswersAfterSubmit);
        setShowLeaderboard(Boolean(data.quiz.showLeaderboard));
        setAnonymizeLeaderboard(Boolean(data.quiz.anonymizeLeaderboard));
        setPrivacyNotice(data.quiz.privacyNotice ?? DEFAULT_PRIVACY_NOTICE);
        const loadedRules = data.quiz.quizRules || '';
        const loadedShowRules = Boolean(data.quiz.showQuizRules);
        setQuizRules(loadedRules);
        setShowQuizRules(loadedShowRules);
        rulesToggleManuallySetRef.current = Boolean(loadedRules.trim() && !loadedShowRules);
        setShowOrganisers(Boolean(data.quiz.showOrganisers));
        setWhatsappGroupUrl(data.quiz.whatsappGroupUrl || '');
        setOrganisers(
          (data.quiz.organisers || []).map((org) => ({
            ...org,
            localId: generateId('org'),
          }))
        );
        setPassPercent(data.quiz.passPercent);
        setTabSwitchTracking(data.quiz.tabSwitchTracking);
        setTheme(data.quiz.theme);
        setFeedbackConfig(data.quiz.feedbackConfig || DEFAULT_FEEDBACK_CONFIG);
        setQuestions(data.questions);
        setFormFields(data.formFields);
        setFeedbackQuestions(data.feedbackQuestions || []);
        setLoading(false);
        setTimeout(() => {
          initializedRef.current = true;
        }, 50);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load quiz.');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [quizId, user, authLoading, navigate]);

  const markDirty = useCallback(() => {
    if (!initializedRef.current) return;
    setIsDirty(true);
    setSaveStatus('unsaved');
  }, []);

  const performSave = useCallback(async () => {
    if (!quizId || !quizMeta || !user || isUploadingImages) return;

    const committedValues = new Map<string, number | string>();
    commitRegistryRef.current.forEach((fn, key) => {
      committedValues.set(key, fn());
    });

    const effectiveStartAtStr = committedValues.has('startAtStr')
      ? String(committedValues.get('startAtStr'))
      : startAtStr;
    const effectiveEndAtStr = committedValues.has('endAtStr')
      ? String(committedValues.get('endAtStr'))
      : endAtStr;
    const effectiveTimeLimitMinutes = committedValues.has('timeLimitMinutes')
      ? Number(committedValues.get('timeLimitMinutes'))
      : timeLimitMinutes;
    const effectivePassPercent = committedValues.has('passPercent')
      ? Number(committedValues.get('passPercent'))
      : passPercent;
    const effectiveQuestions = questions.map((q) => {
      const ptsKey = `q:${q.id}:points`;
      const negKey = `q:${q.id}:negativePoints`;
      const tlKey = `q:${q.id}:timeLimitSeconds`;
      return {
        ...q,
        points: committedValues.has(ptsKey) ? Number(committedValues.get(ptsKey)) : q.points,
        negativePoints: committedValues.has(negKey)
          ? Number(committedValues.get(negKey))
          : q.negativePoints,
        timeLimitSeconds: committedValues.has(tlKey)
          ? Number(committedValues.get(tlKey))
          : q.timeLimitSeconds,
      };
    });

    setSaveStatus('saving');
    setSaveError(null);
    try {
      const syncedSlug = await saveQuizDraft(
        quizId,
        {
          title: title || 'Untitled Quiz',
          description,
          welcomeMessage,
          thankYouMessage,
          resultMessage,
          startAt: fromDateTimeLocalValue(effectiveStartAtStr),
          endAt: fromDateTimeLocalValue(effectiveEndAtStr),
          timeLimitMinutes: effectiveTimeLimitMinutes,
          attemptLimitPerEmail,
          shuffleQuestions,
          shuffleOptions,
          showScoreImmediately,
          showAnswersAfterSubmit,
          showLeaderboard,
          anonymizeLeaderboard,
          privacyNotice,
          quizRules,
          showQuizRules,
          showOrganisers,
          whatsappGroupUrl,
          organisers: organisers.map(({ localId: _localId, ...rest }) => rest),
          passPercent: effectivePassPercent,
          accessCodeHash,
          theme,
          feedbackConfig,
          tabSwitchTracking,
        },
        effectiveQuestions,
        formFields,
        {
          ownerId: user.uid,
          status: quizMeta.status,
          currentSlug: quizMeta.slug,
          slugCustomized: quizMeta.slugCustomized,
        },
        feedbackQuestions
      );
      if (syncedSlug && syncedSlug !== quizMeta.slug) {
        setQuizMeta((prev) => (prev ? { ...prev, slug: syncedSlug } : prev));
      }
      setIsDirty(false);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to autosave draft.');
    }
  }, [
    quizId,
    quizMeta,
    user,
    isUploadingImages,
    title,
    description,
    welcomeMessage,
    thankYouMessage,
    resultMessage,
    startAtStr,
    endAtStr,
    timeLimitMinutes,
    attemptLimitPerEmail,
    shuffleQuestions,
    shuffleOptions,
    showScoreImmediately,
    showAnswersAfterSubmit,
    showLeaderboard,
    anonymizeLeaderboard,
    privacyNotice,
    quizRules,
    showQuizRules,
    showOrganisers,
    whatsappGroupUrl,
    organisers,
    passPercent,
    accessCodeHash,
    theme,
    feedbackConfig,
    tabSwitchTracking,
    questions,
    formFields,
    feedbackQuestions,
  ]);

  // Autosave every 2.5 seconds after edits (paused while images are uploading or numeric/time field is focused)
  useEffect(() => {
    if (!isDirty || !initializedRef.current || isUploadingImages) return;
    const activeEl = document.activeElement as HTMLElement | null;
    if (
      activeEl?.getAttribute('data-numeric-input') === 'true' ||
      activeEl?.getAttribute('data-datetime-input') === 'true'
    ) {
      const onBlurResume = () => {
        setAutosaveTick((t) => t + 1);
      };
      activeEl.addEventListener('blur', onBlurResume, { once: true });
      return () => activeEl.removeEventListener('blur', onBlurResume);
    }
    const timer = setTimeout(() => {
      performSave();
    }, 2500);
    return () => clearTimeout(timer);
  }, [isDirty, isUploadingImages, performSave, autosaveTick]);

  const validationIssues = useMemo(() => {
    const issues: Array<{ message: string; tab: BuilderTab }> = [];
    if (!title.trim()) issues.push({ message: 'Quiz title is required.', tab: 'details' });
    if (questions.length === 0) {
      issues.push({
        message: 'Add at least 1 question before publishing.',
        tab: 'questions',
      });
    }
    questions.forEach((q, idx) => {
      const label = `Question ${idx + 1}`;
      if (!q.text.trim()) {
        issues.push({ message: `${label} is missing question text.`, tab: 'questions' });
      }
      if (q.imageUrl && !isSafeImageSource(q.imageUrl)) {
        issues.push({
          message: `${label} image must be a valid http(s) URL or uploaded image.`,
          tab: 'questions',
        });
      }
      if (q.type === 'short') {
        if (!q.correctText.trim()) {
          issues.push({
            message: `${label} (Short text) requires an expected answer.`,
            tab: 'questions',
          });
        }
      } else if (q.type === 'truths_lie') {
        if (q.options.length !== 3) {
          issues.push({
            message: `${label} (Two truths and one lie) must have exactly 3 statements.`,
            tab: 'questions',
          });
        }
        const lieCount = q.options.filter((o) => o.isCorrect).length;
        if (lieCount !== 1) {
          issues.push({
            message: `${label} must have 1 statement marked as the lie.`,
            tab: 'questions',
          });
        }
        if (q.options.some((o) => !o.text.trim())) {
          issues.push({ message: `${label} has an empty statement.`, tab: 'questions' });
        }
      } else {
        if (q.options.length < 2) {
          issues.push({
            message: `${label} must have at least 2 options.`,
            tab: 'questions',
          });
        }
        const correctCount = q.options.filter((o) => o.isCorrect).length;
        if (correctCount === 0) {
          issues.push({
            message: `${label} must have at least 1 correct option marked.`,
            tab: 'questions',
          });
        }
        if ((q.type === 'single' || q.type === 'truefalse') && correctCount > 1) {
          issues.push({
            message: `${label} (${q.type}) can only have 1 correct option.`,
            tab: 'questions',
          });
        }
        if (q.options.some((o) => !o.text.trim())) {
          issues.push({ message: `${label} has an empty option.`, tab: 'questions' });
        }
      }
    });
    if (theme.logoUrl && !isSafeImageSource(theme.logoUrl)) {
      issues.push({
        message: 'Logo image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    if (theme.bannerUrl && !isSafeImageSource(theme.bannerUrl)) {
      issues.push({
        message: 'Banner image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    if (theme.backgroundImageUrl && !isSafeImageSource(theme.backgroundImageUrl)) {
      issues.push({
        message: 'Background image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    (theme.backgroundArtworkUrls || []).forEach((url, idx) => {
      if (url.trim() && !isSafeImageSource(url.trim())) {
        issues.push({
          message: `Background artwork URL #${idx + 1} must be a valid http(s) URL.`,
          tab: 'theme',
        });
      }
    });
    if (theme.welcomeCoverUrl && !isSafeImageSource(theme.welcomeCoverUrl)) {
      issues.push({
        message: 'Welcome cover image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    if (feedbackConfig.enabled) {
      feedbackQuestions.forEach((fq, idx) => {
        const label = `Feedback question ${idx + 1}`;
        if (!fq.text.trim()) {
          issues.push({ message: `${label} is missing question text.`, tab: 'feedback' });
        }
        if (fq.type === 'choice' && fq.options.filter((o) => o.trim()).length < 2) {
          issues.push({
            message: `${label} (Multiple choice) requires at least 2 options.`,
            tab: 'feedback',
          });
        }
      });
    }
    if (whatsappGroupUrl.trim() && !isValidHttpsUrl(whatsappGroupUrl)) {
      issues.push({
        message: 'WhatsApp group link must start with https://.',
        tab: 'settings',
      });
    }
    organisers.forEach((org, idx) => {
      const label = `Organiser ${idx + 1}`;
      if (!org.name.trim()) {
        issues.push({ message: `${label} name is required.`, tab: 'settings' });
      }
      if (org.photoUrl.trim() && !isSafeImageSource(org.photoUrl)) {
        issues.push({
          message: `${label} photo must be a valid URL or uploaded image.`,
          tab: 'settings',
        });
      }
      if (org.linkedinUrl.trim() && !isValidHttpsUrl(org.linkedinUrl)) {
        issues.push({
          message: `${label} LinkedIn URL must start with https://.`,
          tab: 'settings',
        });
      }
      if (org.email.trim() && !isValidEmail(org.email)) {
        issues.push({
          message: `${label} email address is not valid.`,
          tab: 'settings',
        });
      }
      if (org.phone.trim() && !isValidPhone(org.phone)) {
        issues.push({
          message: `${label} phone number is not valid.`,
          tab: 'settings',
        });
      }
    });
    return issues;
  }, [title, questions, theme, feedbackConfig.enabled, feedbackQuestions, whatsappGroupUrl, organisers]);

  const validationErrors = useMemo(
    () => validationIssues.map((issue) => issue.message),
    [validationIssues]
  );

  const handleApplyAccessCode = async () => {
    if (!quizId || !newAccessCode.trim()) return;
    const hash = await hashAccessCode(quizId, newAccessCode);
    setAccessCodeHash(hash);
    setNewAccessCode('');
    markDirty();
  };

  const handleGenerateAccessCode = async () => {
    if (!quizId) return;
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let generated = '';
    for (let i = 0; i < 6; i += 1) {
      generated += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    setNewAccessCode(generated);
    setShowAccessCode(true);
    const hash = await hashAccessCode(quizId, generated);
    setAccessCodeHash(hash);
    markDirty();
  };

  const handleClearAccessCode = () => {
    setAccessCodeHash('');
    setNewAccessCode('');
    markDirty();
  };

  const handleQuickSetDates = (modeType: 'hour' | 'day' | 'clear') => {
    if (modeType === 'clear') {
      setStartAtStr('');
      setEndAtStr('');
      markDirty();
      return;
    }
    const now = new Date();
    const offsetMs = modeType === 'hour' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const end = new Date(now.getTime() + offsetMs);
    setStartAtStr(toDateTimeLocalValue(now));
    setEndAtStr(toDateTimeLocalValue(end));
    markDirty();
  };

  const handleConfirmResetRecommendedSettings = () => {
    setTimeLimitMinutes(0);
    setStartAtStr('');
    setEndAtStr('');
    setAttemptLimitPerEmail(false);
    setTabSwitchTracking(true);
    setShuffleQuestions(false);
    setShuffleOptions(false);
    setPassPercent(50);
    setShowScoreImmediately(true);
    setShowAnswersAfterSubmit(false);
    setShowLeaderboard(false);
    setAnonymizeLeaderboard(false);
    setPrivacyNotice(DEFAULT_PRIVACY_NOTICE);
    setShowQuizRules(Boolean(quizRules.trim()));
    rulesToggleManuallySetRef.current = false;
    setShowOrganisers(false);
    setShowResetSettingsModal(false);
    markDirty();
  };

  const handleAddOrganiser = () => {
    if (organisers.length >= MAX_ORGANISERS_COUNT) return;
    setOrganisers((prev) => [
      ...prev,
      {
        localId: generateId('org'),
        name: '',
        role: '',
        photoUrl: '',
        linkedinUrl: '',
        email: '',
        phone: '',
      },
    ]);
    markDirty();
  };

  const handleUpdateOrganiser = (index: number, patch: Partial<QuizOrganiser>) => {
    setOrganisers((prev) => prev.map((org, i) => (i === index ? { ...org, ...patch } : org)));
    markDirty();
  };

  const handleMoveOrganiser = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= organisers.length) return;
    setOrganisers((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    markDirty();
  };

  const handleRemoveOrganiser = (index: number) => {
    setOrganisers((prev) => prev.filter((_, i) => i !== index));
    markDirty();
  };

  const handleDuplicateQuiz = async () => {
    if (!quizId || !user || duplicatingQuiz || isUploadingImages) return;
    setDuplicatingQuiz(true);
    setSaveError(null);
    try {
      if (isDirty) {
        await performSave();
      }
      const newId = await duplicateQuiz(quizId, user.uid);
      navigate(`/quiz/${newId}/edit`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to duplicate quiz.');
    } finally {
      setDuplicatingQuiz(false);
    }
  };

  const handleDeleteQuizConfirm = async () => {
    if (!quizMeta || !user) return;
    await deleteQuizCompletely(quizMeta, user.uid);
    setShowDeleteQuizModal(false);
    navigate('/dashboard');
  };

  const handleAddQuestion = (type: QuestionType = 'single') => {
    const qId = generateId('q');
    const opts =
      type === 'short'
        ? []
        : type === 'truefalse'
        ? [
            { id: generateId('opt'), text: 'True', isCorrect: true, position: 0 },
            { id: generateId('opt'), text: 'False', isCorrect: false, position: 1 },
          ]
        : type === 'truths_lie'
        ? [
            { id: generateId('opt'), text: 'Statement 1', isCorrect: true, position: 0 },
            { id: generateId('opt'), text: 'Statement 2', isCorrect: false, position: 1 },
            { id: generateId('opt'), text: 'Statement 3', isCorrect: false, position: 2 },
          ]
        : [
            { id: generateId('opt'), text: 'Option 1', isCorrect: true, position: 0 },
            { id: generateId('opt'), text: 'Option 2', isCorrect: false, position: 1 },
          ];

    const next: EditableQuestion = {
      id: qId,
      text: '',
      type,
      points: 1,
      negativePoints: 0,
      timeLimitSeconds: 0,
      imageUrl: '',
      position: questions.length,
      publicOptions: opts.map(({ id, text, position }) => ({ id, text, position })),
      options: opts,
      correctText: '',
    };
    setQuestions((prev) => [...prev, next]);
    markDirty();
  };

  const handleUpdateQuestion = (index: number, patch: Partial<EditableQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q;
        const updated = { ...q, ...patch };
        if (patch.type && patch.type !== q.type) {
          if (patch.type === 'short') {
            updated.options = [];
          } else if (patch.type === 'truefalse') {
            updated.options = [
              { id: generateId('opt'), text: 'True', isCorrect: true, position: 0 },
              { id: generateId('opt'), text: 'False', isCorrect: false, position: 1 },
            ];
          } else if (patch.type === 'truths_lie') {
            const baseOpts =
              q.type === 'short' || q.type === 'truefalse' ? [] : q.options.slice(0, 3);
            const built = [0, 1, 2].map((pos) => {
              const existing = baseOpts[pos];
              return {
                id: existing?.id || generateId('opt'),
                text: existing?.text || `Statement ${pos + 1}`,
                isCorrect: existing?.isCorrect ?? false,
                position: pos,
              };
            });
            let hasLie = false;
            const normalized = built.map((opt) => {
              if (opt.isCorrect && !hasLie) {
                hasLie = true;
                return opt;
              }
              return { ...opt, isCorrect: false };
            });
            if (!hasLie) {
              normalized[0] = { ...normalized[0], isCorrect: true };
            }
            updated.options = normalized;
          } else if (q.type === 'short' || q.type === 'truefalse') {
            updated.options = [
              { id: generateId('opt'), text: 'Option 1', isCorrect: true, position: 0 },
              { id: generateId('opt'), text: 'Option 2', isCorrect: false, position: 1 },
            ];
          } else if (patch.type === 'single') {
            let foundFirst = false;
            updated.options = updated.options.map((o) => {
              if (o.isCorrect && !foundFirst) {
                foundFirst = true;
                return o;
              }
              return { ...o, isCorrect: false };
            });
          }
        }
        return updated;
      })
    );
    markDirty();
  };

  const handleDuplicateQuestion = (index: number) => {
    const source = questions[index];
    const clonedOpts = source.options.map((o) => ({
      ...o,
      id: generateId('opt'),
    }));
    const clone: EditableQuestion = {
      ...source,
      id: generateId('q'),
      text: `${source.text} (Copy)`,
      options: clonedOpts,
      publicOptions: clonedOpts.map(({ id, text, position }) => ({ id, text, position })),
    };
    setQuestions((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, clone);
      return next.map((q, idx) => ({ ...q, position: idx }));
    });
    markDirty();
  };

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((q, idx) => ({ ...q, position: idx }));
    });
    markDirty();
  };

  const handleDeleteQuestion = (index: number) => {
    setQuestions((prev) =>
      prev.filter((_, i) => i !== index).map((q, idx) => ({ ...q, position: idx }))
    );
    markDirty();
  };

  const handleAddOption = (qIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const nextOpt = {
          id: generateId('opt'),
          text: `Option ${q.options.length + 1}`,
          isCorrect: false,
          position: q.options.length,
        };
        return { ...q, options: [...q.options, nextOpt] };
      })
    );
    markDirty();
  };

  const handleRemoveOption = (qIndex: number, optIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex || q.options.length <= 2) return q;
        const nextOpts = q.options
          .filter((_, oi) => oi !== optIndex)
          .map((o, idx) => ({ ...o, position: idx }));
        return { ...q, options: nextOpts };
      })
    );
    markDirty();
  };

  const handleToggleCorrectOption = (qIndex: number, optIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const isSingle = q.type === 'single' || q.type === 'truefalse' || q.type === 'truths_lie';
        const nextOpts = q.options.map((o, oi) => {
          if (isSingle) {
            return { ...o, isCorrect: oi === optIndex };
          }
          return oi === optIndex ? { ...o, isCorrect: !o.isCorrect } : o;
        });
        return { ...q, options: nextOpts };
      })
    );
    markDirty();
  };

  const handleMoveFormField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= formFields.length) return;
    setFormFields((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((f, idx) => ({ ...f, position: idx }));
    });
    markDirty();
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    const label = customLabel.trim();
    if (!label) return;
    const key = `custom_${label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32)}_${Date.now().toString(36).slice(-4)}`;
    const options =
      customType === 'dropdown'
        ? customOptionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const newField: FormFieldDoc = {
      id: generateId('ff'),
      key,
      label,
      type: customType,
      required: customRequired,
      enabled: true,
      position: formFields.length,
      options,
      isDefault: false,
    };
    setFormFields((prev) => [...prev, newField]);
    setCustomLabel('');
    setCustomType('text');
    setCustomRequired(false);
    setCustomOptionsText('');
    markDirty();
  };

  const handleAddFeedbackQuestion = (type: FeedbackQuestionType) => {
    const next: FeedbackQuestionDoc = {
      id: generateId('fbq'),
      text: '',
      type,
      required: false,
      position: feedbackQuestions.length,
      options: type === 'choice' ? ['Option 1', 'Option 2'] : [],
    };
    setFeedbackQuestions((prev) => [...prev, next]);
    markDirty();
  };

  const handleUpdateFeedbackQuestion = (
    index: number,
    patch: Partial<FeedbackQuestionDoc>
  ) => {
    setFeedbackQuestions((prev) =>
      prev.map((fq, i) => {
        if (i !== index) return fq;
        const updated = { ...fq, ...patch };
        if (patch.type && patch.type !== fq.type) {
          updated.options =
            patch.type === 'choice'
              ? fq.options.length >= 2
                ? fq.options
                : ['Option 1', 'Option 2']
              : [];
        }
        return updated;
      })
    );
    markDirty();
  };

  const handleMoveFeedbackQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= feedbackQuestions.length) return;
    setFeedbackQuestions((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((fq, pos) => ({ ...fq, position: pos }));
    });
    markDirty();
  };

  const handleDeleteFeedbackQuestion = (index: number) => {
    setFeedbackQuestions((prev) =>
      prev.filter((_, i) => i !== index).map((fq, pos) => ({ ...fq, position: pos }))
    );
    markDirty();
  };

  const handlePreview = async () => {
    if (!quizId) return;
    if (isDirty) {
      await performSave();
    }
    navigate(`/preview/${quizId}`);
  };

  const handleOpenShare = async () => {
    if (!quizId || isUploadingImages) return;
    if (isDirty) {
      await performSave();
    }
    navigate(`/quiz/${quizId}/share`);
  };

  const handlePublish = async () => {
    if (!quizId || !user || publishing || isUploadingImages) return;
    if (validationIssues.length > 0) {
      setActiveTab(validationIssues[0].tab);
      return;
    }
    setPublishing(true);
    try {
      await performSave();
      const publishedSlug = await publishQuiz(quizId, user.uid, quizMeta?.slug);
      setQuizMeta((prev) =>
        prev ? { ...prev, status: 'published', slug: publishedSlug || prev.slug } : prev
      );
      navigate(`/quiz/${quizId}/share`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to publish quiz.');
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (!quizId || !user || publishing || isUploadingImages) return;
    setPublishing(true);
    setSaveError(null);
    try {
      if (isDirty) {
        await performSave();
      }
      await updateQuizStatus(quizId, 'draft');
      setQuizMeta((prev) => (prev ? { ...prev, status: 'draft' } : prev));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to unpublish quiz.');
    } finally {
      setPublishing(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`builder-${quizId || 'default'}-${activeTab}`} />
        <Navbar />
        <FullPageSpinner label="Loading quiz builder..." />
      </div>
    );
  }

  if (loadError || !quizMeta) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`builder-${quizId || 'default'}-${activeTab}`} />
        <Navbar />
        <div className="w-full max-w-full sm:max-w-lg mx-auto px-4 mt-8 sm:mt-12">
          <div className="p-6 ql-card text-center space-y-4">
            <p className="text-sm font-medium text-red-700 dark:text-red-400 wrap-anywhere">
              {loadError || 'Quiz not found'}
            </p>
            <div className="flex justify-center">
              <OwnerBackButton className="w-full sm:w-auto" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const previewAppearance = resolveQuizAppearance(theme, mode === 'dark');
  const normalizedBgImg = normalizeImageUrl(theme.backgroundImageUrl || '');
  const validArtworkUrls = (theme.backgroundArtworkUrls || [])
    .map((u) => normalizeImageUrl(u))
    .filter((u) => u && isSafeImageSource(u));
  const previewArtworkUrl =
    validArtworkUrls[0] ||
    (normalizedBgImg && isSafeImageSource(normalizedBgImg) ? normalizedBgImg : '');
  const previewPaletteVariant = mode === 'dark' ? previewPalette.dark : previewPalette.light;
  const previewLightOverlay = previewAppearance.isLightText;

  const inputClass =
    'w-full px-3.5 py-2.5 text-base sm:text-sm bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600 dark:focus:ring-blue-400/35 dark:focus:border-blue-400';
  const smallInputClass =
    'w-full px-3 py-2 text-base sm:text-sm bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600 dark:focus:ring-blue-400/35 dark:focus:border-blue-400';

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 transition-colors">
      <PainterlyBackground transitionKey={`builder-${quizId || 'default'}-${activeTab}`} />
      <Navbar />

      {/* Builder Toolbar */}
      <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 sticky top-14 sm:top-16 z-20 transition-colors">
        <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <OwnerBackButton />
            <h1 className="text-base font-semibold text-slate-900 dark:text-white truncate min-w-0">
              {title || 'Untitled Quiz'}
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {isUploadingImages && 'Uploading image...'}
              {!isUploadingImages && saveStatus === 'saving' && 'Saving...'}
              {!isUploadingImages && saveStatus === 'saved' && 'Saved'}
              {!isUploadingImages && saveStatus === 'unsaved' && 'Unsaved changes'}
              {!isUploadingImages && saveStatus === 'error' && 'Save error'}
            </span>
          </div>

          <div className="relative shrink-0" ref={headerMenuRef}>
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((prev) => !prev)}
              aria-expanded={headerMenuOpen}
              aria-haspopup="menu"
              aria-label="Quiz actions menu"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {headerMenuOpen && (
              <div
                role="menu"
                aria-label="Quiz actions"
                className="absolute right-0 top-12 w-52 max-w-[calc(100vw-2rem)] ql-card py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={saveStatus === 'saving' || isUploadingImages}
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    performSave();
                  }}
                  className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-left"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{isUploadingImages ? 'Uploading...' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={isUploadingImages}
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    handlePreview();
                  }}
                  className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors text-left"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>Preview</span>
                </button>

                {quizMeta.status === 'published' ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={publishing || isUploadingImages}
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      handleUnpublish();
                    }}
                    className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-50 transition-colors text-left"
                  >
                    {publishing ? (
                      <InlineSpinner className="w-4 h-4 shrink-0" />
                    ) : (
                      <EyeOff className="w-4 h-4 shrink-0" />
                    )}
                    <span>Unpublish</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={publishing || isUploadingImages}
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      handlePublish();
                    }}
                    className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-50 transition-colors text-left"
                  >
                    {publishing ? (
                      <InlineSpinner className="w-4 h-4 shrink-0" />
                    ) : (
                      <Rocket className="w-4 h-4 shrink-0" />
                    )}
                    <span>Publish</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Builder Tabs */}
        <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { id: 'details', label: 'Details' },
              { id: 'questions', label: `Questions (${questions.length})` },
              { id: 'formFields', label: 'Form Fields' },
              { id: 'theme', label: 'Theme' },
              { id: 'feedback', label: `Feedback (${feedbackQuestions.length})` },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 sm:px-4 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors duration-200 whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <main className="w-full max-w-full lg:max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 ql-page-enter">
        {saveError && (
          <div
            role="alert"
            className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 wrap-anywhere"
          >
            {saveError}
          </div>
        )}

        {validationErrors.length > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 space-y-1.5 wrap-anywhere">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Required before publishing</span>
            </div>
            <ul className="text-xs text-amber-800 dark:text-amber-200/90 list-disc pl-5 space-y-0.5">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* TAB 1: DETAILS */}
        {activeTab === 'details' && (
          <section key="tab-details" className="ql-card p-5 sm:p-6 space-y-6 ql-page-enter">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="quiz-title"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Quiz Title
                </label>
                <input
                  id="quiz-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    markDirty();
                  }}
                  maxLength={160}
                  className={inputClass}
                />
                <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">
                    Short link preview:
                  </span>
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 wrap-anywhere">
                    {liveShortPreviewDisplayUrl}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="quiz-desc"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="quiz-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    markDirty();
                  }}
                  maxLength={2000}
                  placeholder="Describe what this assessment covers..."
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="quiz-welcome"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Welcome Message (shown before starting)
                </label>
                <textarea
                  id="quiz-welcome"
                  rows={2}
                  value={welcomeMessage}
                  onChange={(e) => {
                    setWelcomeMessage(e.target.value);
                    markDirty();
                  }}
                  maxLength={2000}
                  className={inputClass}
                />
              </div>

              {quizId && user && (
                <ImageFieldControl
                  id="quiz-welcome-cover"
                  label="Welcome / Start Screen Cover Image (optional)"
                  value={theme.welcomeCoverUrl || ''}
                  onChange={(nextUrl) => {
                    setTheme((prev) => ({ ...prev, welcomeCoverUrl: nextUrl }));
                    markDirty();
                  }}
                  maxWidth={1600}
                  onUploadStateChange={handleUploadStateChange}
                />
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="quiz-thankyou"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Thank-You Message
                  </label>
                  <textarea
                    id="quiz-thankyou"
                    rows={2}
                    value={thankYouMessage}
                    onChange={(e) => {
                      setThankYouMessage(e.target.value);
                      markDirty();
                    }}
                    maxLength={2000}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="quiz-result-msg"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Result Message
                  </label>
                  <textarea
                    id="quiz-result-msg"
                    rows={2}
                    value={resultMessage}
                    onChange={(e) => {
                      setResultMessage(e.target.value);
                      markDirty();
                    }}
                    maxLength={2000}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="quiz-start-date"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Start Date &amp; Time (optional)
                </label>
                <DateTimeSplitInput
                  dateId="quiz-start-date"
                  timeId="quiz-start-time"
                  labelPrefix="Start"
                  value={startAtStr}
                  defaultTime="00:00"
                  onChangeRaw={markDirty}
                  onCommit={(nextVal) => {
                    setStartAtStr(nextVal);
                    markDirty();
                  }}
                  registerCommit={registerDateTimeCommit}
                  commitKey="startAtStr"
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="quiz-end-date"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  End Date &amp; Time (optional)
                </label>
                <DateTimeSplitInput
                  dateId="quiz-end-date"
                  timeId="quiz-end-time"
                  labelPrefix="End"
                  value={endAtStr}
                  defaultTime="23:59"
                  onChangeRaw={markDirty}
                  onCommit={(nextVal) => {
                    setEndAtStr(nextVal);
                    markDirty();
                  }}
                  registerCommit={registerDateTimeCommit}
                  commitKey="endAtStr"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-slate-900 dark:text-white">
                    Access Code (optional)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {accessCodeHash
                      ? 'An access code is currently active. Students must enter it before filling out the form.'
                      : 'No access code set. Anyone with the link can open the quiz.'}
                  </p>
                </div>
                {accessCodeHash && (
                  <button
                    type="button"
                    onClick={handleClearAccessCode}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700"
                  >
                    Remove access code
                  </button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2 max-w-md">
                <input
                  type="text"
                  value={newAccessCode}
                  onChange={(e) => setNewAccessCode(e.target.value)}
                  placeholder={
                    accessCodeHash
                      ? 'Enter new access code to replace'
                      : 'Enter access code (e.g. CS101)'
                  }
                  aria-label="Access code"
                  className="flex-1 px-3.5 py-2.5 min-h-[44px] text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200"
                />
                <button
                  type="button"
                  onClick={handleApplyAccessCode}
                  disabled={!newAccessCode.trim()}
                  className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Set code
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: QUESTIONS */}
        {activeTab === 'questions' && (
          <section key="tab-questions" className="space-y-6 ql-page-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 ql-card p-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Add questions and mark correct answers. Answer keys are never exposed to students.
              </p>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 w-full sm:w-auto">
                {(
                  [
                    { type: 'single', label: '+ Single choice' },
                    { type: 'multiple', label: '+ Multiple choice' },
                    { type: 'truefalse', label: '+ True / False' },
                    { type: 'truths_lie', label: '+ Two truths & 1 lie' },
                    { type: 'short', label: '+ Short text' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleAddQuestion(item.type)}
                    className="ql-btn-secondary w-full sm:w-auto px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="ql-card p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No questions yet.
                </p>
                <button
                  type="button"
                  onClick={() => handleAddQuestion('single')}
                  className="ql-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Add first question
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {questions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="ql-card p-5 sm:p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Q{qIdx + 1}
                        </span>
                        <select
                          aria-label={`Question ${qIdx + 1} type`}
                          value={q.type}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, { type: e.target.value as QuestionType })
                          }
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200"
                        >
                          <option value="single">Single choice</option>
                          <option value="multiple">Multiple choice</option>
                          <option value="truefalse">True / False</option>
                          <option value="truths_lie">Two truths and one lie</option>
                          <option value="short">Short text</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(qIdx, -1)}
                          disabled={qIdx === 0}
                          aria-label="Move question up"
                          className="p-2 min-w-[36px] min-h-[36px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(qIdx, 1)}
                          disabled={qIdx === questions.length - 1}
                          aria-label="Move question down"
                          className="p-2 min-w-[36px] min-h-[36px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuestion(qIdx)}
                          aria-label="Duplicate question"
                          className="p-2 min-w-[36px] min-h-[36px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(qIdx)}
                          aria-label="Delete question"
                          className="p-2 min-w-[36px] min-h-[36px] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Question Text
                      </label>
                      <textarea
                        rows={2}
                        value={q.text}
                        onChange={(e) => handleUpdateQuestion(qIdx, { text: e.target.value })}
                        placeholder="Type your question here..."
                        className={inputClass}
                      />
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                      <div>
                        <label
                          htmlFor={`question-points-${q.id}`}
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Points
                        </label>
                        <NumericInput
                          id={`question-points-${q.id}`}
                          ariaLabel={`Question ${qIdx + 1} points`}
                          value={q.points}
                          min={0}
                          max={1000}
                          step={0.5}
                          defaultValue={0}
                          allowDecimal
                          onChangeRaw={markDirty}
                          onCommit={(nextVal) => handleUpdateQuestion(qIdx, { points: nextVal })}
                          registerCommit={registerNumericCommit}
                          commitKey={`q:${q.id}:points`}
                          className={`${smallInputClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`question-neg-points-${q.id}`}
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Negative Points
                        </label>
                        <NumericInput
                          id={`question-neg-points-${q.id}`}
                          ariaLabel={`Question ${qIdx + 1} negative points`}
                          value={q.negativePoints}
                          min={0}
                          max={1000}
                          step={0.25}
                          defaultValue={0}
                          allowDecimal
                          onChangeRaw={markDirty}
                          onCommit={(nextVal) =>
                            handleUpdateQuestion(qIdx, { negativePoints: nextVal })
                          }
                          registerCommit={registerNumericCommit}
                          commitKey={`q:${q.id}:negativePoints`}
                          className={`${smallInputClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`question-time-${q.id}`}
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Time Limit (sec, opt.)
                        </label>
                        <NumericInput
                          id={`question-time-${q.id}`}
                          ariaLabel={`Question ${qIdx + 1} time limit in seconds`}
                          value={q.timeLimitSeconds}
                          min={0}
                          max={3600}
                          step={1}
                          defaultValue={0}
                          onChangeRaw={markDirty}
                          onCommit={(nextVal) =>
                            handleUpdateQuestion(qIdx, { timeLimitSeconds: nextVal })
                          }
                          registerCommit={registerNumericCommit}
                          commitKey={`q:${q.id}:timeLimitSeconds`}
                          className={`${smallInputClass} tabular-nums`}
                        />
                      </div>
                    </div>

                    {quizId && user && (
                      <ImageFieldControl
                        id={`question-img-${q.id}`}
                        label="Question Image (optional)"
                        value={q.imageUrl}
                        onChange={(nextUrl) => handleUpdateQuestion(qIdx, { imageUrl: nextUrl })}
                        maxWidth={800}
                        placeholder="Direct link or Google Drive share link"
                        onUploadStateChange={handleUploadStateChange}
                      />
                    )}

                    {/* Answer Editor */}
                    {q.type === 'short' ? (
                      <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Expected Answer (case-insensitive, trimmed automatically)
                        </label>
                        <input
                          type="text"
                          value={q.correctText}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, { correctText: e.target.value })
                          }
                          placeholder="Enter exact expected text answer"
                          className={inputClass}
                        />
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            {q.type === 'truths_lie'
                              ? 'Statements (enter 3 statements and mark the 1 lie)'
                              : `Options (${
                                  q.type === 'multiple'
                                    ? 'check all correct answers'
                                    : 'mark one correct answer'
                                })`}
                          </span>
                          {q.type !== 'truefalse' && q.type !== 'truths_lie' && (
                            <button
                              type="button"
                              onClick={() => handleAddOption(qIdx)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add option
                            </button>
                          )}
                        </div>

                        {q.options.map((opt, optIdx) => (
                          <div key={opt.id} className="flex items-center gap-2.5">
                            {q.type === 'truths_lie' ? (
                              <button
                                type="button"
                                onClick={() => handleToggleCorrectOption(qIdx, optIdx)}
                                aria-label={`Mark statement ${optIdx + 1} as the lie`}
                                aria-pressed={opt.isCorrect}
                                className={`px-2.5 h-9 rounded-lg border text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                                  opt.isCorrect
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{opt.isCorrect ? 'The lie' : 'Truth'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleCorrectOption(qIdx, optIdx)}
                                aria-label={`Mark option ${optIdx + 1} as correct`}
                                aria-pressed={opt.isCorrect}
                                className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                                  opt.isCorrect
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 hover:border-slate-500'
                                }`}
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            )}
                            <input
                              type="text"
                              value={opt.text}
                              disabled={q.type === 'truefalse'}
                              placeholder={
                                q.type === 'truths_lie' ? `Statement ${optIdx + 1}` : undefined
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? {
                                          ...item,
                                          options: item.options.map((o, oi) =>
                                            oi === optIdx ? { ...o, text: val } : o
                                          ),
                                        }
                                      : item
                                  )
                                );
                                markDirty();
                              }}
                              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg disabled:bg-slate-50 dark:disabled:bg-slate-800/40"
                            />
                            {q.type !== 'truefalse' &&
                              q.type !== 'truths_lie' &&
                              q.options.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOption(qIdx, optIdx)}
                                  aria-label="Remove option"
                                  className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: FORM FIELDS */}
        {activeTab === 'formFields' && (
          <section key="tab-formFields" className="space-y-6 ql-page-enter">
            <div className="ql-card p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Respondent Form Fields
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose which details students submit before starting. Email is always required.
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {formFields.map((field, idx) => {
                  const isEmail = field.type === 'email' || field.key === 'email';
                  return (
                    <div
                      key={field.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          id={`enable-${field.id}`}
                          type="checkbox"
                          checked={field.enabled}
                          disabled={isEmail}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setFormFields((prev) =>
                              prev.map((f, i) => (i === idx ? { ...f, enabled: checked } : f))
                            );
                            markDirty();
                          }}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                        />
                        <div>
                          <label
                            htmlFor={`enable-${field.id}`}
                            className="text-sm font-medium text-slate-900 dark:text-slate-100"
                          >
                            {field.label}
                          </label>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Type: {field.type}
                            {field.options.length > 0 && ` (${field.options.join(', ')})`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={field.required}
                            disabled={isEmail || !field.enabled}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setFormFields((prev) =>
                                prev.map((f, i) => (i === idx ? { ...f, required: checked } : f))
                              );
                              markDirty();
                            }}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                          />
                          Required
                        </label>
                        <button
                          type="button"
                          onClick={() => handleMoveFormField(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${field.label} up`}
                          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveFormField(idx, 1)}
                          disabled={idx === formFields.length - 1}
                          aria-label={`Move ${field.label} down`}
                          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        {!field.isDefault && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormFields((prev) =>
                                prev
                                  .filter((_, i) => i !== idx)
                                  .map((f, pos) => ({ ...f, position: pos }))
                              );
                              markDirty();
                            }}
                            aria-label={`Delete ${field.label}`}
                            className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Add Custom Field */}
            <form
              onSubmit={handleAddCustomField}
              className="ql-card p-5 sm:p-6 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Custom Field
              </h3>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="custom-field-label"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Field Label
                  </label>
                  <input
                    id="custom-field-label"
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="e.g. Department"
                    className={smallInputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-field-type"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Field Type
                  </label>
                  <select
                    id="custom-field-type"
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value as FormFieldType)}
                    className={smallInputClass}
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="dropdown">Dropdown</option>
                    <option value="yesno">Yes / No</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={customRequired}
                      onChange={(e) => setCustomRequired(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                    />
                    Required field
                  </label>
                </div>
              </div>

              {customType === 'dropdown' && (
                <div>
                  <label
                    htmlFor="custom-field-options"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Dropdown Options (comma-separated)
                  </label>
                  <input
                    id="custom-field-options"
                    type="text"
                    value={customOptionsText}
                    onChange={(e) => setCustomOptionsText(e.target.value)}
                    placeholder="First Year, Second Year, Third Year, Final Year"
                    className={smallInputClass}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={!customLabel.trim()}
                className="ql-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                Add field
              </button>
            </form>
          </section>
        )}

        {/* TAB 6: SETTINGS */}
        {activeTab === 'settings' && (
          <section key="tab-settings" className="space-y-6 ql-page-enter">
            {/* Top Status & Reset Bar */}
            <div className="ql-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Quiz Settings
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isUploadingImages && 'Uploading image...'}
                  {!isUploadingImages && saveStatus === 'saving' && 'Saving...'}
                  {!isUploadingImages && saveStatus === 'saved' && 'Saved'}
                  {!isUploadingImages && saveStatus === 'unsaved' && 'Unsaved changes'}
                  {!isUploadingImages && saveStatus === 'error' && 'Save error'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowResetSettingsModal(true)}
                className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to recommended
              </button>
            </div>

            {/* Section 1: Quiz timing */}
            <div className="ql-card p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Quiz timing
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Set when this quiz opens and closes, and how long students have to finish.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="settings-start-date"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Start date &amp; time
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    Leave blank to let students start immediately.
                  </p>
                  <DateTimeSplitInput
                    dateId="settings-start-date"
                    timeId="settings-start-time"
                    labelPrefix="Start"
                    value={startAtStr}
                    defaultTime="00:00"
                    onChangeRaw={markDirty}
                    onCommit={(nextVal) => {
                      setStartAtStr(nextVal);
                      markDirty();
                    }}
                    registerCommit={registerDateTimeCommit}
                    commitKey="startAtStr"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-end-date"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    End date &amp; time
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    Leave blank to keep the quiz open until you close it.
                  </p>
                  <DateTimeSplitInput
                    dateId="settings-end-date"
                    timeId="settings-end-time"
                    labelPrefix="End"
                    value={endAtStr}
                    defaultTime="23:59"
                    onChangeRaw={markDirty}
                    onCommit={(nextVal) => {
                      setEndAtStr(nextVal);
                      markDirty();
                    }}
                    registerCommit={registerDateTimeCommit}
                    commitKey="endAtStr"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickSetDates('hour')}
                  className="ql-btn-secondary w-full sm:w-auto px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Open now for 1 hour
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSetDates('day')}
                  className="ql-btn-secondary w-full sm:w-auto px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Open for 1 day
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSetDates('clear')}
                  className="ql-btn-secondary w-full sm:w-auto px-3 py-2 min-h-[38px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Clear dates
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor="setting-time-slider"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Time limit
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Set total minutes per attempt, or 0 for no time limit.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {timeLimitMinutes === 0 ? 'No limit' : `${timeLimitMinutes} min`}
                    </span>
                    <NumericInput
                      id="setting-time"
                      ariaLabel="Time limit in minutes"
                      value={timeLimitMinutes}
                      min={0}
                      max={1440}
                      step={1}
                      defaultValue={0}
                      onChangeRaw={markDirty}
                      onCommit={(nextVal) => {
                        setTimeLimitMinutes(nextVal);
                        markDirty();
                      }}
                      registerCommit={registerNumericCommit}
                      commitKey="timeLimitMinutes"
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
                <input
                  id="setting-time-slider"
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={Math.min(180, timeLimitMinutes)}
                  onChange={(e) => {
                    setTimeLimitMinutes(Math.max(0, Number(e.target.value) || 0));
                    markDirty();
                  }}
                  className="w-full accent-slate-900 dark:accent-blue-400"
                />
              </div>
            </div>

            {/* Section 2: Access */}
            <div className="ql-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Access</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Control who can enter the quiz and track student focus during attempts.
                </p>
              </div>

              <div className="space-y-3 pb-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor="settings-access-code"
                      className="block text-sm font-medium text-slate-900 dark:text-slate-100"
                    >
                      Access code
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {accessCodeHash
                        ? 'An access code is active; students must enter it before starting.'
                        : 'Optional passcode students must enter before they can open the quiz.'}
                    </p>
                  </div>
                  {accessCodeHash && (
                    <button
                      type="button"
                      onClick={handleClearAccessCode}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline self-start sm:self-center shrink-0"
                    >
                      Remove code
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="settings-access-code"
                      type={showAccessCode ? 'text' : 'password'}
                      value={newAccessCode}
                      onChange={(e) => setNewAccessCode(e.target.value)}
                      placeholder={
                        accessCodeHash
                          ? 'Enter new code to replace active code'
                          : 'Enter access code (e.g. CS101)'
                      }
                      className="w-full pl-3.5 pr-11 py-2.5 min-h-[44px] text-base sm:text-sm bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/35"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((prev) => !prev)}
                      aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                    >
                      {showAccessCode ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateAccessCode}
                    className="ql-btn-secondary w-full sm:w-auto px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Generate code
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyAccessCode}
                    disabled={!newAccessCode.trim()}
                    className="ql-btn-primary w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                  >
                    Set code
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
                <SettingsSwitchRow
                  id="attempt-limit"
                  label="Limit attempts per email"
                  help="Allow each email address to submit only one response."
                  checked={attemptLimitPerEmail}
                  onChange={(checked) => {
                    setAttemptLimitPerEmail(checked);
                    markDirty();
                  }}
                />
                <SettingsSwitchRow
                  id="tab-switch"
                  label="Track tab switches"
                  help="Count how many times a student leaves the quiz window during an attempt."
                  checked={tabSwitchTracking}
                  onChange={(checked) => {
                    setTabSwitchTracking(checked);
                    markDirty();
                  }}
                />
              </div>
            </div>

            {/* Section 3: Question and answer behavior */}
            <div className="ql-card p-5 sm:p-6 space-y-2">
              <div className="pb-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Question and answer behavior
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Control how questions and choices appear during each student session.
                </p>
              </div>
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                <SettingsSwitchRow
                  id="shuffle-q"
                  label="Shuffle questions"
                  help="Present questions in a randomized order once per student session."
                  checked={shuffleQuestions}
                  onChange={(checked) => {
                    setShuffleQuestions(checked);
                    markDirty();
                  }}
                />
                <SettingsSwitchRow
                  id="shuffle-opt"
                  label="Shuffle answer options"
                  help="Randomize option order inside choice questions once per session."
                  checked={shuffleOptions}
                  onChange={(checked) => {
                    setShuffleOptions(checked);
                    markDirty();
                  }}
                />
                <SettingsSwitchRow
                  id="allow-going-back"
                  label="Allow going back to earlier questions"
                  help="Lock quiz navigation so answers stay final once submitted."
                  checked={false}
                  disabled
                  note="Quizzes move forward only."
                />
              </div>
            </div>

            {/* Section 4: Results and scoring */}
            <div className="ql-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Results and scoring
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Decide passing score thresholds and what students see after finishing.
                </p>
              </div>

              <div className="space-y-2 pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor="setting-pass-slider"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Pass mark
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Minimum percentage required for a response to count as Passed.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {passPercent}%
                    </span>
                    <NumericInput
                      id="setting-pass"
                      ariaLabel="Pass mark percentage"
                      value={passPercent}
                      min={0}
                      max={100}
                      step={1}
                      defaultValue={0}
                      onChangeRaw={markDirty}
                      onCommit={(nextVal) => {
                        setPassPercent(nextVal);
                        markDirty();
                      }}
                      registerCommit={registerNumericCommit}
                      commitKey="passPercent"
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
                <input
                  id="setting-pass-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={passPercent}
                  onChange={(e) => {
                    setPassPercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)));
                    markDirty();
                  }}
                  className="w-full accent-slate-900 dark:accent-blue-400"
                />
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
                <SettingsSwitchRow
                  id="show-score"
                  label="Show score immediately"
                  help="Display total score and pass status as soon as the quiz is graded."
                  checked={showScoreImmediately}
                  onChange={(checked) => {
                    setShowScoreImmediately(checked);
                    markDirty();
                  }}
                />
                <SettingsSwitchRow
                  id="show-answers"
                  label="Show correct answers after submitting"
                  help="Let students review their answers alongside the correct ones after grading."
                  checked={showAnswersAfterSubmit}
                  onChange={(checked) => {
                    setShowAnswersAfterSubmit(checked);
                    markDirty();
                  }}
                />
                <SettingsSwitchRow
                  id="show-leaderboard"
                  label="Show leaderboard"
                  help="Enable leaderboard rankings on results and response summaries."
                  checked={showLeaderboard}
                  onChange={(checked) => {
                    setShowLeaderboard(checked);
                    markDirty();
                  }}
                />
                <SettingsSwitchRow
                  id="anonymize-leaderboard"
                  label="Anonymize student names on leaderboard"
                  help="Mask student names as initials when leaderboard standings are shown."
                  checked={anonymizeLeaderboard}
                  onChange={(checked) => {
                    setAnonymizeLeaderboard(checked);
                    markDirty();
                  }}
                />
              </div>
            </div>

            {/* Section 5: Messages */}
            <div className="ql-card p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Messages</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize what students read before they begin and after they submit.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="settings-welcome-msg"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Welcome message
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {welcomeMessage.length} / 2000
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  Shown on the start screen before the student clicks Start Quiz.
                </p>
                <textarea
                  id="settings-welcome-msg"
                  rows={2}
                  maxLength={2000}
                  value={welcomeMessage}
                  onChange={(e) => {
                    setWelcomeMessage(e.target.value);
                    markDirty();
                  }}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="settings-thankyou-msg"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Thank-you message
                    </label>
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {thankYouMessage.length} / 2000
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    Main heading displayed after submission.
                  </p>
                  <textarea
                    id="settings-thankyou-msg"
                    rows={2}
                    maxLength={2000}
                    value={thankYouMessage}
                    onChange={(e) => {
                      setThankYouMessage(e.target.value);
                      markDirty();
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="settings-result-msg"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Result message
                    </label>
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {resultMessage.length} / 2000
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    Supporting note shown beneath the thank-you heading.
                  </p>
                  <textarea
                    id="settings-result-msg"
                    rows={2}
                    maxLength={2000}
                    value={resultMessage}
                    onChange={(e) => {
                      setResultMessage(e.target.value);
                      markDirty();
                    }}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* Section 6: Quiz rules */}
            <div className="ql-card p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Quiz rules
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Students read these before they fill in their details.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="settings-quiz-rules"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Quiz rules
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {quizRules.length} / {MAX_QUIZ_RULES_LENGTH}
                  </span>
                </div>
                <textarea
                  id="settings-quiz-rules"
                  rows={5}
                  maxLength={MAX_QUIZ_RULES_LENGTH}
                  value={quizRules}
                  placeholder="Write instructions, eligibility, tie-breakers, or conduct rules for students..."
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    const hadText = Boolean(quizRules.trim());
                    const hasText = Boolean(nextVal.trim());
                    setQuizRules(nextVal);
                    if (!hadText && hasText && !rulesToggleManuallySetRef.current) {
                      setShowQuizRules(true);
                    }
                    markDirty();
                  }}
                  className={inputClass}
                />
              </div>

              <div className="border-t border-slate-200/80 dark:border-slate-800/80">
                <SettingsSwitchRow
                  id="show-quiz-rules"
                  label="Show rules before the form"
                  help="Require students to open and confirm the rules before ticking consent."
                  checked={showQuizRules}
                  onChange={(checked) => {
                    rulesToggleManuallySetRef.current = true;
                    setShowQuizRules(checked);
                    markDirty();
                  }}
                  note={
                    showQuizRules && !quizRules.trim()
                      ? 'Add rules text above so the rules box appears to students.'
                      : undefined
                  }
                />
              </div>
            </div>

            {/* Section 7: Sharing and privacy */}
            <div className="ql-card p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Sharing and privacy
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Copy your quiz link, adjust custom links on Share, and edit the privacy notice.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                <div className="min-w-0">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Public quiz link
                  </span>
                  <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 wrap-anywhere">
                    /{quizMeta.slug || liveShortPreviewSlug}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const fullUrl = formatPublicQuizUrl(
                        quizMeta.slug || liveShortPreviewSlug,
                        true
                      );
                      await navigator.clipboard.writeText(fullUrl);
                      setCopiedSettingsLink(true);
                      setTimeout(() => setCopiedSettingsLink(false), 2000);
                    }}
                    className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {copiedSettingsLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenShare}
                    className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Open Share page
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="settings-privacy-notice"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Privacy notice
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {privacyNotice.length} / 1000
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  Shown above the consent checkbox on the student entry screen.
                </p>
                <textarea
                  id="settings-privacy-notice"
                  rows={3}
                  maxLength={1000}
                  value={privacyNotice}
                  onChange={(e) => {
                    setPrivacyNotice(e.target.value);
                    markDirty();
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Section 8: Organisers and contact */}
            <div className="ql-card p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Organisers and contact
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Optionally show coordinator contact cards and a WhatsApp group link on the quiz end screen.
                </p>
              </div>

              <div className="border-y border-slate-200/80 dark:border-slate-800/80">
                <SettingsSwitchRow
                  id="show-organisers"
                  label="Show organiser details to students at the end"
                  help="Display the contact cards below after students finish the quiz."
                  checked={showOrganisers}
                  onChange={(checked) => {
                    setShowOrganisers(checked);
                    markDirty();
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="settings-whatsapp-url"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  WhatsApp group link (optional)
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  Must start with https:// (for example, https://chat.whatsapp.com/...).
                </p>
                <input
                  id="settings-whatsapp-url"
                  type="url"
                  value={whatsappGroupUrl}
                  onChange={(e) => {
                    setWhatsappGroupUrl(e.target.value);
                    markDirty();
                  }}
                  placeholder="https://chat.whatsapp.com/..."
                  maxLength={500}
                  className={inputClass}
                />
                {whatsappGroupUrl.trim() && !isValidHttpsUrl(whatsappGroupUrl) && (
                  <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                    Enter a valid link starting with https://.
                  </p>
                )}
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Organiser cards ({organisers.length} / {MAX_ORGANISERS_COUNT})
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add up to 10 organisers. Blank optional fields are hidden from students.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOrganiser}
                    disabled={organisers.length >= MAX_ORGANISERS_COUNT}
                    className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add organiser
                  </button>
                </div>

                {organisers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    No organiser cards added yet. Click &ldquo;Add organiser&rdquo; to include a contact card.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {organisers.map((org, orgIdx) => (
                      <div
                        key={org.localId}
                        className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 p-4 space-y-4"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800/80 pb-3">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Organiser {orgIdx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveOrganiser(orgIdx, -1)}
                              disabled={orgIdx === 0}
                              aria-label={`Move organiser ${orgIdx + 1} up`}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveOrganiser(orgIdx, 1)}
                              disabled={orgIdx === organisers.length - 1}
                              aria-label={`Move organiser ${orgIdx + 1} down`}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveOrganiser(orgIdx)}
                              aria-label={`Remove organiser ${orgIdx + 1}`}
                              className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Name (required)
                            </label>
                            <input
                              type="text"
                              value={org.name}
                              maxLength={120}
                              placeholder="e.g. Ananya Sharma"
                              onChange={(e) =>
                                handleUpdateOrganiser(orgIdx, { name: e.target.value })
                              }
                              className={smallInputClass}
                            />
                            {!org.name.trim() && (
                              <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                                Name is required.
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Role (optional)
                            </label>
                            <input
                              type="text"
                              value={org.role}
                              maxLength={120}
                              placeholder="e.g. Event coordinator"
                              onChange={(e) =>
                                handleUpdateOrganiser(orgIdx, { role: e.target.value })
                              }
                              className={smallInputClass}
                            />
                          </div>
                        </div>

                        <ImageFieldControl
                          id={`organiser-photo-${org.localId}`}
                          label="Photo (optional)"
                          value={org.photoUrl}
                          onChange={(nextUrl) =>
                            handleUpdateOrganiser(orgIdx, { photoUrl: nextUrl })
                          }
                          maxWidth={600}
                          placeholder="Photo URL or upload image"
                          onUploadStateChange={handleUploadStateChange}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              LinkedIn URL (optional)
                            </label>
                            <input
                              type="url"
                              value={org.linkedinUrl}
                              maxLength={500}
                              placeholder="https://linkedin.com/in/..."
                              onChange={(e) =>
                                handleUpdateOrganiser(orgIdx, { linkedinUrl: e.target.value })
                              }
                              className={smallInputClass}
                            />
                            {org.linkedinUrl.trim() && !isValidHttpsUrl(org.linkedinUrl) && (
                              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                Must start with https://.
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Email (optional)
                            </label>
                            <input
                              type="email"
                              value={org.email}
                              maxLength={254}
                              placeholder="name@example.com"
                              onChange={(e) =>
                                handleUpdateOrganiser(orgIdx, { email: e.target.value })
                              }
                              className={smallInputClass}
                            />
                            {org.email.trim() && !isValidEmail(org.email) && (
                              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                Enter a valid email.
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Phone (optional)
                            </label>
                            <input
                              type="tel"
                              value={org.phone}
                              maxLength={32}
                              placeholder="+91 98765 43210"
                              onChange={(e) =>
                                handleUpdateOrganiser(orgIdx, { phone: e.target.value })
                              }
                              className={smallInputClass}
                            />
                            {org.phone.trim() && !isValidPhone(org.phone) && (
                              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                Enter a valid phone number.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                Only add people who agree to share these details with students.
              </p>
            </div>

            {/* Section 9: Danger zone */}
            <div className="ql-card p-5 sm:p-6 space-y-4 border-red-200/80 dark:border-red-900/50">
              <div>
                <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
                  Danger zone
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Create a fresh draft copy of this quiz or permanently remove it and all responses.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleDuplicateQuiz}
                  disabled={duplicatingQuiz || isUploadingImages}
                  className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {duplicatingQuiz ? <InlineSpinner className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {duplicatingQuiz ? 'Duplicating...' : 'Duplicate quiz'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteQuizModal(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete quiz
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: THEME */}
        {activeTab === 'theme' && (
          <section key="tab-theme" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ql-page-enter">
            <div className="lg:col-span-6 ql-card p-5 sm:p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Public Quiz Theme
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose a card style, customize colors and typography, and upload brand artwork.
                </p>
              </div>

              {/* Card Style Selector (4 options: Glass, Solid, Minimal, Custom) */}
              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                  Card Style
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'glass', label: 'Glass' },
                      { id: 'solid', label: 'Solid' },
                      { id: 'minimal', label: 'Minimal' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((option) => {
                    const selected = (theme.cardStyle || 'solid') === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setTheme((prev) => ({
                            ...prev,
                            cardStyle: option.id as QuizCardStyle,
                          }));
                          markDirty();
                        }}
                        aria-pressed={selected}
                        className={`w-full py-2.5 px-3 min-h-[42px] text-xs font-semibold rounded-lg border transition-colors ${
                          selected
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                  {(theme.cardStyle || 'solid') === 'glass' &&
                    'Semi-transparent frosted white card with backdrop blur over the page background.'}
                  {(theme.cardStyle || 'solid') === 'solid' &&
                    'Opaque white card with soft shadow for crisp readability.'}
                  {(theme.cardStyle || 'solid') === 'minimal' &&
                    'Transparent card with a thin border directly on the page background.'}
                  {(theme.cardStyle || 'solid') === 'custom' &&
                    'Uses your custom card, text, button, accent, and page background colors below.'}
                </p>
              </div>

              {/* Color Controls (all 6 color pickers + hex inputs) */}
              <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {theme.cardStyle === 'custom' ? 'Custom Colors' : 'Theme & Button Colors'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {theme.cardStyle === 'custom' && (
                    <>
                      <div>
                        <label
                          htmlFor="theme-card-bg"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                        >
                          Card background color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="theme-card-bg"
                            type="color"
                            value={theme.cardColor || '#FFFFFF'}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setTheme((prev) => ({
                                ...prev,
                                cardColor: nextVal,
                                cardTextColor:
                                  prev.cardTextColor ||
                                  (isDarkBackground(nextVal) ? '#F8FAFC' : '#0F172A'),
                              }));
                              markDirty();
                            }}
                            className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800 shrink-0"
                          />
                          <input
                            type="text"
                            aria-label="Card background hex"
                            value={theme.cardColor || '#FFFFFF'}
                            onChange={(e) => {
                              setTheme((prev) => ({ ...prev, cardColor: e.target.value }));
                              markDirty();
                            }}
                            className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="theme-card-text"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                        >
                          Card text color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="theme-card-text"
                            type="color"
                            value={theme.cardTextColor || theme.textColor || '#0F172A'}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setTheme((prev) => ({
                                ...prev,
                                cardTextColor: nextVal,
                                textColor: nextVal,
                              }));
                              markDirty();
                            }}
                            className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800 shrink-0"
                          />
                          <input
                            type="text"
                            aria-label="Card text hex"
                            value={theme.cardTextColor || theme.textColor || '#0F172A'}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setTheme((prev) => ({
                                ...prev,
                                cardTextColor: nextVal,
                                textColor: nextVal,
                              }));
                              markDirty();
                            }}
                            className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="theme-button-color"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Button color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="theme-button-color"
                        type="color"
                        value={theme.buttonColor || theme.primary || '#1E293B'}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setTheme((prev) => ({
                            ...prev,
                            buttonColor: nextVal,
                            primary: nextVal,
                          }));
                          markDirty();
                        }}
                        className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800 shrink-0"
                      />
                      <input
                        type="text"
                        aria-label="Button color hex"
                        value={theme.buttonColor || theme.primary || '#1E293B'}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setTheme((prev) => ({
                            ...prev,
                            buttonColor: nextVal,
                            primary: nextVal,
                          }));
                          markDirty();
                        }}
                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="theme-btn-text-color"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Button text color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="theme-btn-text-color"
                        type="color"
                        value={theme.buttonTextColor || '#FFFFFF'}
                        onChange={(e) => {
                          setTheme((prev) => ({ ...prev, buttonTextColor: e.target.value }));
                          markDirty();
                        }}
                        className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800 shrink-0"
                      />
                      <input
                        type="text"
                        aria-label="Button text hex"
                        value={theme.buttonTextColor || '#FFFFFF'}
                        onChange={(e) => {
                          setTheme((prev) => ({ ...prev, buttonTextColor: e.target.value }));
                          markDirty();
                        }}
                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="theme-accent-color"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Accent color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="theme-accent-color"
                        type="color"
                        value={theme.accentColor || theme.primary || '#2563EB'}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setTheme((prev) => ({
                            ...prev,
                            accentColor: nextVal,
                            primary: prev.cardStyle === 'custom' ? prev.primary : nextVal,
                          }));
                          markDirty();
                        }}
                        className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800 shrink-0"
                      />
                      <input
                        type="text"
                        aria-label="Accent color hex"
                        value={theme.accentColor || theme.primary || '#2563EB'}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setTheme((prev) => ({
                            ...prev,
                            accentColor: nextVal,
                            primary: prev.cardStyle === 'custom' ? prev.primary : nextVal,
                          }));
                          markDirty();
                        }}
                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>

                  {theme.cardStyle === 'custom' && (
                    <div>
                      <label
                        htmlFor="theme-bg"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                      >
                        Page background color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="theme-bg"
                          type="color"
                          value={theme.background || '#F8FAFC'}
                          onChange={(e) => {
                            setTheme((prev) => ({ ...prev, background: e.target.value }));
                            markDirty();
                          }}
                          className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800 shrink-0"
                        />
                        <input
                          type="text"
                          aria-label="Page background hex"
                          value={theme.background || '#F8FAFC'}
                          onChange={(e) => {
                            setTheme((prev) => ({ ...prev, background: e.target.value }));
                            markDirty();
                          }}
                          className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Text Style Controls (Section E) */}
              <div className="space-y-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Text style
                </span>

                <div>
                  <label
                    htmlFor="theme-font-family"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Font family
                  </label>
                  <select
                    id="theme-font-family"
                    value={theme.fontFamily || 'sans'}
                    onChange={(e) => {
                      setTheme((prev) => ({
                        ...prev,
                        fontFamily: e.target.value as QuizFontFamily,
                      }));
                      markDirty();
                    }}
                    className={smallInputClass}
                  >
                    {FONT_FAMILY_OPTIONS.map((font) => (
                      <option key={font.id} value={font.id}>
                        {font.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="theme-title-size"
                        className="text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        Title size
                      </label>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {theme.titleSize ?? 28}px
                      </span>
                    </div>
                    <input
                      id="theme-title-size"
                      type="range"
                      min={18}
                      max={48}
                      step={1}
                      value={theme.titleSize ?? 28}
                      onChange={(e) => {
                        setTheme((prev) => ({
                          ...prev,
                          titleSize: Number(e.target.value) || 28,
                        }));
                        markDirty();
                      }}
                      className="w-full accent-slate-900 dark:accent-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="theme-body-size"
                        className="text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        Body size
                      </label>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {theme.bodySize ?? 16}px
                      </span>
                    </div>
                    <input
                      id="theme-body-size"
                      type="range"
                      min={12}
                      max={24}
                      step={1}
                      value={theme.bodySize ?? 16}
                      onChange={(e) => {
                        setTheme((prev) => ({
                          ...prev,
                          bodySize: Number(e.target.value) || 16,
                        }));
                        markDirty();
                      }}
                      className="w-full accent-slate-900 dark:accent-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Title weight & style
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTheme((prev) => ({
                            ...prev,
                            titleBold: !(prev.titleBold ?? true),
                          }));
                          markDirty();
                        }}
                        aria-pressed={theme.titleBold ?? true}
                        aria-label="Title bold"
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                          (theme.titleBold ?? true)
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <Bold className="w-3.5 h-3.5" />
                        Bold
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTheme((prev) => ({
                            ...prev,
                            titleItalic: !prev.titleItalic,
                          }));
                          markDirty();
                        }}
                        aria-pressed={Boolean(theme.titleItalic)}
                        aria-label="Title italic"
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                          theme.titleItalic
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <Italic className="w-3.5 h-3.5" />
                        Italic
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Body weight & style
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTheme((prev) => ({
                            ...prev,
                            bodyBold: !prev.bodyBold,
                          }));
                          markDirty();
                        }}
                        aria-pressed={Boolean(theme.bodyBold)}
                        aria-label="Body bold"
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                          theme.bodyBold
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <Bold className="w-3.5 h-3.5" />
                        Bold
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTheme((prev) => ({
                            ...prev,
                            bodyItalic: !prev.bodyItalic,
                          }));
                          markDirty();
                        }}
                        aria-pressed={Boolean(theme.bodyItalic)}
                        aria-label="Body italic"
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                          theme.bodyItalic
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <Italic className="w-3.5 h-3.5" />
                        Italic
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Text alignment
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'left', label: 'Left', icon: AlignLeft },
                          { id: 'center', label: 'Center', icon: AlignCenter },
                          { id: 'right', label: 'Right', icon: AlignRight },
                        ] as const
                      ).map((alignOpt) => {
                        const Icon = alignOpt.icon;
                        const active = (theme.textAlign || 'left') === alignOpt.id;
                        return (
                          <button
                            key={alignOpt.id}
                            type="button"
                            onClick={() => {
                              setTheme((prev) => ({
                                ...prev,
                                textAlign: alignOpt.id as QuizTextAlign,
                              }));
                              markDirty();
                            }}
                            aria-pressed={active}
                            className={`inline-flex items-center justify-center gap-1 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors ${
                              active
                                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{alignOpt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="theme-line-spacing"
                        className="text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        Line spacing
                      </label>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {(theme.lineSpacing ?? 1.5).toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="theme-line-spacing"
                      type="range"
                      min={1.2}
                      max={2.0}
                      step={0.05}
                      value={theme.lineSpacing ?? 1.5}
                      onChange={(e) => {
                        setTheme((prev) => ({
                          ...prev,
                          lineSpacing: Number(e.target.value) || 1.5,
                        }));
                        markDirty();
                      }}
                      className="w-full accent-slate-900 dark:accent-slate-100 mt-2"
                    />
                  </div>
                </div>
              </div>

              {quizId && user && (
                <>
                  <ImageFieldControl
                    id="theme-logo"
                    label="Logo Image (optional)"
                    value={theme.logoUrl}
                    onChange={(nextUrl) => {
                      setTheme((prev) => ({ ...prev, logoUrl: nextUrl }));
                      markDirty();
                    }}
                    maxWidth={800}
                    onUploadStateChange={handleUploadStateChange}
                  />

                  <ImageFieldControl
                    id="theme-banner"
                    label="Banner Image (optional)"
                    value={theme.bannerUrl}
                    onChange={(nextUrl) => {
                      setTheme((prev) => ({ ...prev, bannerUrl: nextUrl }));
                      markDirty();
                    }}
                    maxWidth={1600}
                    onUploadStateChange={handleUploadStateChange}
                  />

                  <ImageFieldControl
                    id="theme-bg-image"
                    label="Background Image (optional)"
                    value={theme.backgroundImageUrl || ''}
                    onChange={(nextUrl) => {
                      setTheme((prev) => ({ ...prev, backgroundImageUrl: nextUrl }));
                      markDirty();
                    }}
                    maxWidth={1600}
                    onUploadStateChange={handleUploadStateChange}
                  />

                  {/* Up to 5 rotating background artwork URLs */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Background Artwork URLs (optional, up to 5)
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          One is picked at random per visit with a soft readability overlay. Leave
                          empty for the rotating watercolor background.
                        </p>
                      </div>
                      {(theme.backgroundArtworkUrls || []).length < 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTheme((prev) => ({
                              ...prev,
                              backgroundArtworkUrls: [
                                ...(prev.backgroundArtworkUrls || []).slice(0, 4),
                                '',
                              ],
                            }));
                            markDirty();
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add URL ({(theme.backgroundArtworkUrls || []).length}/5)
                        </button>
                      )}
                    </div>

                    {(theme.backgroundArtworkUrls || []).length > 0 && (
                      <div className="space-y-2">
                        {(theme.backgroundArtworkUrls || []).map((artUrl, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="url"
                              value={artUrl}
                              onChange={(e) => {
                                const val = normalizeImageUrl(e.target.value);
                                setTheme((prev) => {
                                  const next = [...(prev.backgroundArtworkUrls || [])];
                                  next[idx] = val;
                                  return { ...prev, backgroundArtworkUrls: next };
                                });
                                markDirty();
                              }}
                              placeholder={`Artwork URL #${idx + 1} (https://...)`}
                              aria-label={`Background artwork URL ${idx + 1}`}
                              className="flex-1 min-w-0 px-3 py-2 text-xs bg-white/90 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setTheme((prev) => ({
                                  ...prev,
                                  backgroundArtworkUrls: (prev.backgroundArtworkUrls || []).filter(
                                    (_, i) => i !== idx
                                  ),
                                }));
                                markDirty();
                              }}
                              aria-label={`Remove artwork URL ${idx + 1}`}
                              className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Live Theme Preview */}
            <div className="lg:col-span-6 space-y-2 lg:sticky lg:top-36">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Live Student View Preview
              </p>
              <div
                className="relative rounded-xl border border-white/70 dark:border-slate-800/80 p-5 sm:p-6 overflow-hidden shadow-sm transition-colors"
                style={{
                  backgroundColor:
                    previewAppearance.pageBackgroundColor || previewPaletteVariant.base,
                }}
              >
                {/* Mini Painterly Wash + Blobs (shown unless custom solid page bg overrides) */}
                {!previewAppearance.pageBackgroundColor && (
                  <>
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{ backgroundImage: previewPaletteVariant.wash }}
                    />
                    <div
                      className="absolute -top-12 -left-12 w-44 h-44 rounded-full blur-2xl opacity-55 pointer-events-none"
                      style={{ backgroundColor: previewPaletteVariant.blobs[0] }}
                    />
                    <div
                      className="absolute -bottom-12 -right-10 w-44 h-44 rounded-full blur-2xl opacity-55 pointer-events-none"
                      style={{ backgroundColor: previewPaletteVariant.blobs[2] }}
                    />
                  </>
                )}

                {previewArtworkUrl && (
                  <>
                    <SafeImage
                      src={previewArtworkUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none max-w-none"
                    />
                    <div
                      className={`absolute inset-0 backdrop-blur-[2px] pointer-events-none ${
                        previewLightOverlay ? 'bg-slate-950/55' : 'bg-white/60'
                      }`}
                      aria-hidden="true"
                    />
                  </>
                )}

                <div
                  className={`relative z-10 rounded-2xl border overflow-hidden transition-colors ${previewAppearance.cardSurfaceClass}`}
                  style={previewAppearance.cardSurfaceStyle}
                >
                  {theme.bannerUrl && isSafeImageSource(theme.bannerUrl) && (
                    <SafeImage
                      src={theme.bannerUrl}
                      alt="Banner preview"
                      className="w-full aspect-video sm:aspect-[16/6] object-cover object-center block"
                    />
                  )}
                  <div className="p-5 space-y-4">
                    <div className="flex flex-col min-[360px]:flex-row min-[360px]:items-center gap-3 sm:gap-4">
                      {theme.logoUrl && isSafeImageSource(theme.logoUrl) && (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/95 border border-slate-200/80 p-1.5 sm:p-2 shrink-0 flex items-center justify-center shadow-xs">
                          <SafeImage
                            src={theme.logoUrl}
                            alt="Logo preview"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}
                      <h3
                        className="flex-1 min-w-0 wrap-anywhere"
                        style={previewAppearance.titleStyle}
                      >
                        {title || 'Untitled Quiz'}
                      </h3>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-300/40 overflow-hidden">
                      <div
                        className="h-full w-2/3 rounded-full"
                        style={{ backgroundColor: previewAppearance.accentColor }}
                      />
                    </div>
                    {theme.welcomeCoverUrl && isSafeImageSource(theme.welcomeCoverUrl) && (
                      <SafeImage
                        src={theme.welcomeCoverUrl}
                        alt="Welcome cover preview"
                        className="w-full max-w-full max-h-40 object-cover object-center rounded-lg"
                      />
                    )}
                    <p className="opacity-90 wrap-anywhere" style={previewAppearance.bodyStyle}>
                      {welcomeMessage || 'Welcome! Please fill in your details below to begin.'}
                    </p>
                    <button
                      type="button"
                      className="w-full py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-95"
                      style={{
                        backgroundColor: previewAppearance.buttonColor,
                        color: previewAppearance.buttonTextColor,
                        fontFamily: previewAppearance.fontFamilyCss,
                      }}
                    >
                      Start Quiz
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 6: FEEDBACK (Section F) */}
        {activeTab === 'feedback' && (
          <section key="tab-feedback" className="space-y-6 ql-page-enter">
            <div className="ql-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      End-of-Quiz Feedback Form
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    When enabled, students see a &ldquo;Share your feedback&rdquo; button after
                    submitting their quiz. Feedback is stored separately from quiz answers.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={feedbackConfig.enabled}
                    onChange={(e) => {
                      setFeedbackConfig((prev) => ({ ...prev, enabled: e.target.checked }));
                      markDirty();
                    }}
                    className="w-5 h-5 rounded border-slate-300 dark:border-slate-600"
                  />
                  Enable feedback form
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="fb-heading"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Form Heading
                  </label>
                  <input
                    id="fb-heading"
                    type="text"
                    maxLength={160}
                    value={feedbackConfig.heading}
                    onChange={(e) => {
                      setFeedbackConfig((prev) => ({ ...prev, heading: e.target.value }));
                      markDirty();
                    }}
                    placeholder="Share your feedback"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="fb-intro"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Intro Message
                  </label>
                  <input
                    id="fb-intro"
                    type="text"
                    maxLength={1000}
                    value={feedbackConfig.intro}
                    onChange={(e) => {
                      setFeedbackConfig((prev) => ({ ...prev, intro: e.target.value }));
                      markDirty();
                    }}
                    placeholder="Let us know how this quiz went for you."
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 ql-card p-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Add questions for students to rate or comment on after completing the quiz.
              </p>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 w-full sm:w-auto">
                {(
                  [
                    { type: 'rating', label: '+ Rating (1–5 stars)' },
                    { type: 'short', label: '+ Short text' },
                    { type: 'long', label: '+ Long text' },
                    { type: 'yesno', label: '+ Yes / No' },
                    { type: 'choice', label: '+ Multiple choice' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleAddFeedbackQuestion(item.type)}
                    className="ql-btn-secondary w-full sm:w-auto px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {feedbackQuestions.length === 0 ? (
              <div className="ql-card p-8 sm:p-10 text-center space-y-3">
                <Star className="w-7 h-7 text-amber-500 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No feedback questions yet.
                </p>
                <button
                  type="button"
                  onClick={() => handleAddFeedbackQuestion('rating')}
                  className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Add 5-star rating question
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {feedbackQuestions.map((fq, idx) => (
                  <div
                    key={fq.id}
                    className="ql-card p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                          F{idx + 1}
                        </span>
                        <select
                          aria-label={`Feedback question ${idx + 1} type`}
                          value={fq.type}
                          onChange={(e) =>
                            handleUpdateFeedbackQuestion(idx, {
                              type: e.target.value as FeedbackQuestionType,
                            })
                          }
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="rating">Rating (1–5 stars)</option>
                          <option value="short">Short text</option>
                          <option value="long">Long text</option>
                          <option value="yesno">Yes / No</option>
                          <option value="choice">Multiple choice</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={fq.required}
                            onChange={(e) =>
                              handleUpdateFeedbackQuestion(idx, { required: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                          />
                          Required
                        </label>
                      </div>

                      <div className="flex items-center gap-1 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleMoveFeedbackQuestion(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move feedback question up"
                          className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveFeedbackQuestion(idx, 1)}
                          disabled={idx === feedbackQuestions.length - 1}
                          aria-label="Move feedback question down"
                          className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFeedbackQuestion(idx)}
                          aria-label="Delete feedback question"
                          className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Question Text
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={fq.text}
                        onChange={(e) =>
                          handleUpdateFeedbackQuestion(idx, { text: e.target.value })
                        }
                        placeholder="e.g. How clear were the quiz questions?"
                        className={inputClass}
                      />
                    </div>

                    {fq.type === 'choice' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Choices
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateFeedbackQuestion(idx, {
                                options: [...fq.options, `Option ${fq.options.length + 1}`],
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add choice
                          </button>
                        </div>
                        {fq.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const val = e.target.value;
                                const nextOpts = fq.options.map((o, oi) =>
                                  oi === optIdx ? val : o
                                );
                                handleUpdateFeedbackQuestion(idx, { options: nextOpts });
                              }}
                              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                            />
                            {fq.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateFeedbackQuestion(idx, {
                                    options: fq.options.filter((_, oi) => oi !== optIdx),
                                  })
                                }
                                aria-label="Remove choice"
                                className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {showResetSettingsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-settings-modal-title"
        >
          <div className="ql-card max-w-md w-full p-6 space-y-4">
            <h2
              id="reset-settings-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Reset settings to recommended defaults?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              This resets timing, attempt limits, shuffling, pass mark (50%), score visibility,
              leaderboard options, and the privacy notice. Your questions and title are kept.
            </p>
            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowResetSettingsModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResetRecommendedSettings}
                className="ql-btn-primary w-full sm:w-auto px-4 py-2.5 min-h-[42px] text-sm font-semibold"
              >
                Reset settings
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={showDeleteQuizModal}
        title="Delete this quiz permanently?"
        description="This permanently deletes the quiz, all questions, student responses, feedback, and public links. This action cannot be undone."
        requireTypedTitle={title || quizMeta.title}
        confirmLabel="Delete quiz"
        onCancel={() => setShowDeleteQuizModal(false)}
        onConfirm={handleDeleteQuizConfirm}
      />
    </div>
  );
};
