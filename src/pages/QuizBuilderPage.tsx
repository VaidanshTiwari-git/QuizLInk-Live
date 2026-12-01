import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Bold,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Italic,
  MessageSquare,
  MoreVertical,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  ScanSearch,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import {
  CertificateInteractiveTarget,
  CertificatePreview,
} from '../components/CertificatePreview';
import { CircularColorField } from '../components/ColorWheelPicker';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { ArtworkUrlField, ImageFieldControl } from '../components/ImageFieldControl';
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
  normalizeAttemptLimitPerEmail,
  publishQuiz,
  saveQuizDraft,
  updateQuizStatus,
} from '../firebase/quizService';
import {
  CertificateBackgroundType,
  CertificateCornerStyle,
  CertificateDesign,
  CertificateElement,
  CertificateElementType,
  CertificateNamePosition,
  CertificateRule,
  CertificateType,
  CertificateTypeRuleKind,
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
import { selectGradientForStep } from '../utils/artBackground';
import {
  CERTIFICATE_ELEMENT_CATALOG,
  DEFAULT_CERTIFICATE_DESIGN,
  DEFAULT_CERTIFICATE_NAME_POS,
  buildDefaultCertificateElements,
  createDefaultCertificateElement,
  describeCertificateRule,
  detectCertificateNameLine,
  downloadCertificatePdf,
  formatCertificateDate,
  generateCertificateId,
  sanitizeCertificateDesign,
  sanitizeCertificateElements,
  sanitizeCertificateNamePos,
  sanitizeCertificateTypes,
} from '../utils/certificate';
import { generateId, hashAccessCode } from '../utils/crypto';
import {
  fromDateTimeLocalValue,
  GOOGLE_SEARCH_LINK_ERROR,
  isDarkBackground,
  isGoogleSearchOrShareLink,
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

type BuilderTab =
  | 'details'
  | 'questions'
  | 'formFields'
  | 'theme'
  | 'certificate'
  | 'feedback'
  | 'settings';
type EditableOrganiser = QuizOrganiser & { localId: string };
const VALID_TABS: BuilderTab[] = [
  'details',
  'questions',
  'formFields',
  'theme',
  'certificate',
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
      } ${checked ? 'bg-[var(--ql-btn-bg)]' : 'bg-slate-300 dark:bg-slate-700'}`}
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
  const [attemptLimitPerEmail, setAttemptLimitPerEmail] = useState(1);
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
  const { mode, customColor, isDarkSurface } = useTheme();
  const [tabSwitchTracking, setTabSwitchTracking] = useState(false);
  const [theme, setTheme] = useState<QuizTheme>(DEFAULT_THEME);
  const [feedbackConfig, setFeedbackConfig] = useState<FeedbackConfig>(DEFAULT_FEEDBACK_CONFIG);
  const [certificateEnabled, setCertificateEnabled] = useState(false);
  const [certificateRule, setCertificateRule] = useState<CertificateRule>('passed');
  const [certificateDesign, setCertificateDesign] = useState<CertificateDesign>(
    DEFAULT_CERTIFICATE_DESIGN
  );
  const [certificateTemplateUrl, setCertificateTemplateUrl] = useState('');
  const [certificateNamePos, setCertificateNamePos] = useState<CertificateNamePosition>(
    DEFAULT_CERTIFICATE_NAME_POS
  );
  const [certificateElements, setCertificateElements] = useState<CertificateElement[]>([]);
  const [certificateTypes, setCertificateTypes] = useState<CertificateType[]>([]);
  const [certificatesReleased, setCertificatesReleased] = useState(true);
  const [selectedCertTypeId, setSelectedCertTypeId] = useState<string | null>(null);
  const [selectedCertElementId, setSelectedCertElementId] = useState<string | null>(null);
  const [detectingNameLine, setDetectingNameLine] = useState(false);
  const [lineDetectStatus, setLineDetectStatus] = useState<{
    type: 'found' | 'not_found' | 'cors' | 'info';
    message: string;
  } | null>(null);
  const [sampleCertName, setSampleCertName] = useState('Aarav Sharma');
  const [sampleCertRank, setSampleCertRank] = useState('#1');
  const [activeCertTarget, setActiveCertTarget] = useState<CertificateInteractiveTarget>('name');
  const [downloadingSampleCert, setDownloadingSampleCert] = useState(false);
  const [sampleCertNotice, setSampleCertNotice] = useState<string | null>(null);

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
  const previewPaletteVariant = useMemo(
    () => selectGradientForStep(`builder-${quizId || 'default'}`, mode, customColor),
    [quizId, mode, customColor]
  );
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
        setAttemptLimitPerEmail(normalizeAttemptLimitPerEmail(data.quiz.attemptLimitPerEmail));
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
        setCertificateEnabled(Boolean(data.quiz.certificateEnabled));
        setCertificateRule(data.quiz.certificateRule === 'everyone' ? 'everyone' : 'passed');
        const loadedDesign = sanitizeCertificateDesign(data.quiz.certificateDesign);
        const loadedTemplateUrl = (
          data.quiz.certificateTemplateUrl ||
          (loadedDesign.designMode === 'template' ? loadedDesign.templateImageUrl : '') ||
          ''
        ).trim();
        setCertificateDesign(loadedDesign);
        setCertificateTemplateUrl(loadedTemplateUrl);
        setCertificateNamePos(
          data.quiz.certificateNamePos
            ? sanitizeCertificateNamePos(data.quiz.certificateNamePos)
            : DEFAULT_CERTIFICATE_NAME_POS
        );
        const loadedElements = sanitizeCertificateElements(data.quiz.certificateElements);
        const loadedTypes = sanitizeCertificateTypes(data.quiz.certificateTypes);
        const hasTopNRules = loadedTypes.some((t) => t.rule.kind === 'top_n');
        setCertificateElements(loadedElements);
        setCertificateTypes(loadedTypes);
        setSelectedCertTypeId(loadedTypes[0]?.id ?? null);
        setSelectedCertElementId(
          loadedTypes[0]?.elements?.[0]?.id ?? loadedElements[0]?.id ?? null
        );
        setCertificatesReleased(
          data.quiz.certificatesReleased !== undefined
            ? Boolean(data.quiz.certificatesReleased)
            : !hasTopNRules
        );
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

  const runTemplateLineDetection = useCallback(
    async (imageUrl: string) => {
      const clean = imageUrl.trim();
      if (!clean || !isSafeImageSource(clean)) {
        setLineDetectStatus(null);
        return;
      }
      setDetectingNameLine(true);
      try {
        const res = await detectCertificateNameLine(clean);
        if (res.found) {
          setCertificateNamePos(res.pos);
          setCertificateDesign((prev) => ({
            ...prev,
            namePosition: {
              x: Math.round(res.pos.x),
              y: Math.round(res.pos.y),
            },
          }));
          setLineDetectStatus({
            type: 'found',
            message: `Name line detected automatically (${res.pos.x}% across, ${res.pos.y}% down, width ${res.pos.width}%). Check the red marker below or tap the image to adjust.`,
          });
          markDirty();
        } else if (res.reason === 'cors') {
          setLineDetectStatus({
            type: 'cors',
            message:
              'Could not scan this external link for lines due to website CORS rules. Tap the small preview image once to place the name manually, or upload the PNG/JPG file directly.',
          });
        } else {
          setLineDetectStatus({
            type: 'not_found',
            message:
              'No horizontal name line was found. Tap anywhere on the small template preview below once to set where the student name should go.',
          });
        }
      } finally {
        setDetectingNameLine(false);
      }
    },
    [markDirty]
  );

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
    const effectiveAttemptLimitPerEmail =
      attemptLimitPerEmail === 0
        ? 0
        : committedValues.has('attemptLimitPerEmail')
        ? Number(committedValues.get('attemptLimitPerEmail'))
        : attemptLimitPerEmail;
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
          attemptLimitPerEmail: effectiveAttemptLimitPerEmail,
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
          certificateEnabled,
          certificateRule,
          certificateDesign,
          certificateTemplateUrl,
          certificateNamePos,
          certificateElements,
          certificateTypes,
          certificatesReleased,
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
    certificateEnabled,
    certificateRule,
    certificateDesign,
    certificateTemplateUrl,
    certificateNamePos,
    certificateElements,
    certificateTypes,
    certificatesReleased,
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
      if (q.imageUrl && isGoogleSearchOrShareLink(q.imageUrl)) {
        issues.push({
          message: `${label} image: ${GOOGLE_SEARCH_LINK_ERROR}`,
          tab: 'questions',
        });
      } else if (q.imageUrl && !isSafeImageSource(q.imageUrl)) {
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
    if (theme.logoUrl && isGoogleSearchOrShareLink(theme.logoUrl)) {
      issues.push({
        message: `Logo image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'theme',
      });
    } else if (theme.logoUrl && !isSafeImageSource(theme.logoUrl)) {
      issues.push({
        message: 'Logo image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    if (theme.bannerUrl && isGoogleSearchOrShareLink(theme.bannerUrl)) {
      issues.push({
        message: `Banner image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'theme',
      });
    } else if (theme.bannerUrl && !isSafeImageSource(theme.bannerUrl)) {
      issues.push({
        message: 'Banner image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    if (theme.backgroundImageUrl && isGoogleSearchOrShareLink(theme.backgroundImageUrl)) {
      issues.push({
        message: `Background image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'theme',
      });
    } else if (theme.backgroundImageUrl && !isSafeImageSource(theme.backgroundImageUrl)) {
      issues.push({
        message: 'Background image must be a valid http(s) URL or uploaded image.',
        tab: 'theme',
      });
    }
    (theme.backgroundArtworkUrls || []).forEach((url, idx) => {
      if (url.trim() && isGoogleSearchOrShareLink(url.trim())) {
        issues.push({
          message: `Background artwork URL #${idx + 1}: ${GOOGLE_SEARCH_LINK_ERROR}`,
          tab: 'theme',
        });
      } else if (url.trim() && !isSafeImageSource(url.trim())) {
        issues.push({
          message: `Background artwork URL #${idx + 1} must be a valid http(s) URL.`,
          tab: 'theme',
        });
      }
    });
    if (theme.welcomeCoverUrl && isGoogleSearchOrShareLink(theme.welcomeCoverUrl)) {
      issues.push({
        message: `Welcome cover image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'details',
      });
    } else if (theme.welcomeCoverUrl && !isSafeImageSource(theme.welcomeCoverUrl)) {
      issues.push({
        message: 'Welcome cover image must be a valid http(s) URL or uploaded image.',
        tab: 'details',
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
      if (org.photoUrl.trim() && isGoogleSearchOrShareLink(org.photoUrl)) {
        issues.push({
          message: `${label} photo: ${GOOGLE_SEARCH_LINK_ERROR}`,
          tab: 'settings',
        });
      } else if (org.photoUrl.trim() && !isSafeImageSource(org.photoUrl)) {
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
    const effectiveCertTemplate = (
      certificateTemplateUrl ||
      (certificateDesign.designMode === 'template' ? certificateDesign.templateImageUrl : '') ||
      ''
    ).trim();
    if (effectiveCertTemplate && isGoogleSearchOrShareLink(effectiveCertTemplate)) {
      issues.push({
        message: `Certificate template image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'certificate',
      });
    } else if (effectiveCertTemplate && !isSafeImageSource(effectiveCertTemplate)) {
      issues.push({
        message: 'Certificate template image must be a valid http(s) URL or uploaded image.',
        tab: 'certificate',
      });
    }
    if (certificateDesign.logoUrl && isGoogleSearchOrShareLink(certificateDesign.logoUrl)) {
      issues.push({
        message: `Certificate logo image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'certificate',
      });
    } else if (certificateDesign.logoUrl && !isSafeImageSource(certificateDesign.logoUrl)) {
      issues.push({
        message: 'Certificate logo image must be a valid http(s) URL or uploaded image.',
        tab: 'certificate',
      });
    }
    if (certificateDesign.signatureUrl && isGoogleSearchOrShareLink(certificateDesign.signatureUrl)) {
      issues.push({
        message: `Certificate signature image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'certificate',
      });
    } else if (
      certificateDesign.signatureUrl &&
      !isSafeImageSource(certificateDesign.signatureUrl)
    ) {
      issues.push({
        message: 'Certificate signature image must be a valid http(s) URL or uploaded image.',
        tab: 'certificate',
      });
    }
    if (
      certificateDesign.backgroundType === 'image' &&
      certificateDesign.backgroundImageUrl &&
      isGoogleSearchOrShareLink(certificateDesign.backgroundImageUrl)
    ) {
      issues.push({
        message: `Certificate background image: ${GOOGLE_SEARCH_LINK_ERROR}`,
        tab: 'certificate',
      });
    } else if (
      certificateDesign.backgroundType === 'image' &&
      certificateDesign.backgroundImageUrl &&
      !isSafeImageSource(certificateDesign.backgroundImageUrl)
    ) {
      issues.push({
        message: 'Certificate background image must be a valid http(s) URL or uploaded image.',
        tab: 'certificate',
      });
    }
    certificateTypes.forEach((ct, idx) => {
      const typeLabel = ct.name.trim() || `Certificate Type ${idx + 1}`;
      const ctTemplate = (ct.templateUrl || '').trim();
      if (ctTemplate && isGoogleSearchOrShareLink(ctTemplate)) {
        issues.push({
          message: `${typeLabel} template: ${GOOGLE_SEARCH_LINK_ERROR}`,
          tab: 'certificate',
        });
      } else if (ctTemplate && !isSafeImageSource(ctTemplate)) {
        issues.push({
          message: `${typeLabel} template must be a valid http(s) URL or uploaded image.`,
          tab: 'certificate',
        });
      }
      if (certificateEnabled && ct.rule.kind === 'field_match' && !(ct.rule.fieldValue || '').trim()) {
        issues.push({
          message: `${typeLabel}: enter a value to match for the respondent field rule.`,
          tab: 'certificate',
        });
      }
    });
    return issues;
  }, [
    title,
    questions,
    theme,
    feedbackConfig.enabled,
    feedbackQuestions,
    whatsappGroupUrl,
    organisers,
    certificateEnabled,
    certificateDesign,
    certificateTemplateUrl,
    certificateTypes,
  ]);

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
    setAttemptLimitPerEmail(1);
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
        <PainterlyBackground transitionKey={`builder-${quizId || 'default'}`} />
        <Navbar />
        <FullPageSpinner label="Loading quiz builder..." />
      </div>
    );
  }

  if (loadError || !quizMeta) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`builder-${quizId || 'default'}`} />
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

  const previewAppearance = resolveQuizAppearance(theme, isDarkSurface);
  const normalizedBgImg = normalizeImageUrl(theme.backgroundImageUrl || '');
  const validArtworkUrls = (theme.backgroundArtworkUrls || [])
    .map((u) => normalizeImageUrl(u))
    .filter((u) => u && isSafeImageSource(u));
  const previewArtworkUrl =
    validArtworkUrls[0] ||
    (normalizedBgImg && isSafeImageSource(normalizedBgImg) ? normalizedBgImg : '');
  const previewLightOverlay = previewAppearance.isLightText;

  const inputClass =
    'w-full px-3.5 py-2.5 text-base sm:text-sm bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600 dark:focus:ring-blue-400/35 dark:focus:border-blue-400';
  const smallInputClass =
    'w-full px-3 py-2 text-base sm:text-sm bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600 dark:focus:ring-blue-400/35 dark:focus:border-blue-400';

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 transition-colors">
      <PainterlyBackground transitionKey={`builder-${quizId || 'default'}`} />
      <Navbar />

      {/* Builder Toolbar */}
      <div className="ql-subbar sticky top-14 sm:top-16 z-20 transition-colors">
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
              { id: 'certificate', label: 'Certificate' },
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
                          step={1}
                          defaultValue={0}
                          allowDecimal
                          onChangeRaw={markDirty}
                          onCommit={(nextVal) => handleUpdateQuestion(qIdx, { points: nextVal })}
                          registerCommit={registerNumericCommit}
                          commitKey={`q:${q.id}:points`}
                          wrapperClassName="w-full"
                          className="px-3 py-2 text-base sm:text-sm"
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
                          step={1}
                          defaultValue={0}
                          allowDecimal
                          onChangeRaw={markDirty}
                          onCommit={(nextVal) =>
                            handleUpdateQuestion(qIdx, { negativePoints: nextVal })
                          }
                          registerCommit={registerNumericCommit}
                          commitKey={`q:${q.id}:negativePoints`}
                          wrapperClassName="w-full"
                          className="px-3 py-2 text-base sm:text-sm"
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
                          wrapperClassName="w-full"
                          className="px-3 py-2 text-base sm:text-sm"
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
                      wrapperClassName="w-28 shrink-0"
                      className="px-2.5 py-1.5 text-sm sm:text-xs font-mono"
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
                <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <label
                      htmlFor="attempt-limit"
                      className="block text-sm font-medium text-slate-900 dark:text-slate-100"
                    >
                      Maximum attempts per email
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      How many times the same email can submit this quiz.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {attemptLimitPerEmail === 0
                        ? 'Unlimited'
                        : `${attemptLimitPerEmail} ${
                            attemptLimitPerEmail === 1 ? 'attempt' : 'attempts'
                          }`}
                    </span>
                    <NumericInput
                      id="attempt-limit"
                      ariaLabel="Maximum attempts per email"
                      value={attemptLimitPerEmail === 0 ? 1 : attemptLimitPerEmail}
                      min={1}
                      max={50}
                      step={1}
                      defaultValue={1}
                      disabled={attemptLimitPerEmail === 0}
                      onChangeRaw={markDirty}
                      onCommit={(nextVal) => {
                        setAttemptLimitPerEmail(nextVal);
                        markDirty();
                      }}
                      registerCommit={attemptLimitPerEmail > 0 ? registerNumericCommit : undefined}
                      commitKey="attemptLimitPerEmail"
                      wrapperClassName="w-28 shrink-0"
                      className="px-2.5 py-1.5 text-sm sm:text-xs font-mono"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={attemptLimitPerEmail === 0}
                        onChange={(e) => {
                          setAttemptLimitPerEmail(e.target.checked ? 0 : 1);
                          markDirty();
                        }}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
                      />
                      Unlimited
                    </label>
                  </div>
                </div>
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
                      wrapperClassName="w-28 shrink-0"
                      className="px-2.5 py-1.5 text-sm sm:text-xs font-mono"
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

            {/* Section 4b: Certificates */}
            <div className="ql-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Certificates
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically generate an A4 landscape PDF certificate when a student qualifies.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('certificate')}
                  className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <Award className="w-3.5 h-3.5" />
                  Customize Certificate
                </button>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
                <SettingsSwitchRow
                  id="setting-offer-certificate"
                  label="Offer certificate"
                  help="Generate and show a downloadable certificate on the student result screen."
                  checked={certificateEnabled}
                  onChange={(checked) => {
                    setCertificateEnabled(checked);
                    markDirty();
                  }}
                />
                {certificateEnabled && (
                  <div className="py-4 space-y-2">
                    <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                      Who receives a certificate
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(
                        [
                          {
                            id: 'passed',
                            label: 'Only passed students',
                            desc: `Requires at least ${passPercent}% to earn the certificate.`,
                          },
                          {
                            id: 'everyone',
                            label: 'Everyone who submits',
                            desc: 'Issued immediately to all respondents after submission.',
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = certificateRule === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setCertificateRule(opt.id);
                              markDirty();
                            }}
                            aria-pressed={selected}
                            className={`text-left p-3 rounded-xl border transition-colors ${
                              selected
                                ? 'border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/35'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                              {opt.label}
                            </span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {opt.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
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
                            ? 'ql-btn-primary !rounded-lg'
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
                      <CircularColorField
                        id="theme-card-bg"
                        label="Card background color"
                        hexAriaLabel="Card background hex"
                        value={theme.cardColor || '#FFFFFF'}
                        onChange={(nextVal) => {
                          setTheme((prev) => ({
                            ...prev,
                            cardColor: nextVal,
                            cardTextColor:
                              prev.cardTextColor ||
                              (isDarkBackground(nextVal) ? '#F8FAFC' : '#0F172A'),
                          }));
                          markDirty();
                        }}
                      />

                      <CircularColorField
                        id="theme-card-text"
                        label="Card text color"
                        hexAriaLabel="Card text hex"
                        value={theme.cardTextColor || theme.textColor || '#0F172A'}
                        onChange={(nextVal) => {
                          setTheme((prev) => ({
                            ...prev,
                            cardTextColor: nextVal,
                            textColor: nextVal,
                          }));
                          markDirty();
                        }}
                      />
                    </>
                  )}

                  <CircularColorField
                    id="theme-button-color"
                    label="Button color"
                    hexAriaLabel="Button color hex"
                    value={theme.buttonColor || theme.primary || '#1E293B'}
                    onChange={(nextVal) => {
                      setTheme((prev) => ({
                        ...prev,
                        buttonColor: nextVal,
                        primary: nextVal,
                      }));
                      markDirty();
                    }}
                  />

                  <CircularColorField
                    id="theme-btn-text-color"
                    label="Button text color"
                    hexAriaLabel="Button text hex"
                    value={theme.buttonTextColor || '#FFFFFF'}
                    onChange={(nextVal) => {
                      setTheme((prev) => ({ ...prev, buttonTextColor: nextVal }));
                      markDirty();
                    }}
                  />

                  <CircularColorField
                    id="theme-accent-color"
                    label="Accent color"
                    hexAriaLabel="Accent color hex"
                    value={theme.accentColor || theme.primary || '#2563EB'}
                    onChange={(nextVal) => {
                      setTheme((prev) => ({
                        ...prev,
                        accentColor: nextVal,
                        primary: prev.cardStyle === 'custom' ? prev.primary : nextVal,
                      }));
                      markDirty();
                    }}
                  />

                  {theme.cardStyle === 'custom' && (
                    <CircularColorField
                      id="theme-bg"
                      label="Page background color"
                      hexAriaLabel="Page background hex"
                      value={theme.background || '#F8FAFC'}
                      onChange={(nextVal) => {
                        setTheme((prev) => ({ ...prev, background: nextVal }));
                        markDirty();
                      }}
                    />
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
                            ? 'ql-btn-primary !rounded-lg'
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
                            ? 'ql-btn-primary !rounded-lg'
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
                            ? 'ql-btn-primary !rounded-lg'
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
                            ? 'ql-btn-primary !rounded-lg'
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
                                ? 'ql-btn-primary !rounded-lg'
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
                      <div className="space-y-3">
                        {(theme.backgroundArtworkUrls || []).map((artUrl, idx) => (
                          <ArtworkUrlField
                            key={idx}
                            index={idx}
                            value={artUrl}
                            onChange={(val) => {
                              setTheme((prev) => {
                                const next = [...(prev.backgroundArtworkUrls || [])];
                                next[idx] = val;
                                return { ...prev, backgroundArtworkUrls: next };
                              });
                              markDirty();
                            }}
                            onRemove={() => {
                              setTheme((prev) => ({
                                ...prev,
                                backgroundArtworkUrls: (prev.backgroundArtworkUrls || []).filter(
                                  (_, i) => i !== idx
                                ),
                              }));
                              markDirty();
                            }}
                          />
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

        {/* TAB 5b: CERTIFICATE DESIGNER */}
        {activeTab === 'certificate' && (() => {
          const activeCertType =
            certificateTypes.find((t) => t.id === selectedCertTypeId) ||
            certificateTypes[0] ||
            null;
          const activeElements = activeCertType
            ? sanitizeCertificateElements(activeCertType.elements)
            : certificateElements;
          const activeTemplateUrl = activeCertType
            ? activeCertType.designMode === 'template'
              ? (activeCertType.templateUrl || '').trim()
              : ''
            : certificateTemplateUrl.trim();
          const activeNamePos = activeCertType?.namePos
            ? sanitizeCertificateNamePos(activeCertType.namePos)
            : certificateNamePos;
          const activeDesign = activeCertType?.design
            ? sanitizeCertificateDesign({
                ...certificateDesign,
                ...activeCertType.design,
                organiserName:
                  activeCertType.design.organiserName || certificateDesign.organiserName,
                signatureUrl:
                  activeCertType.design.signatureUrl || certificateDesign.signatureUrl,
                logoUrl: activeCertType.design.logoUrl || certificateDesign.logoUrl,
              })
            : certificateDesign;
          const selectedElement =
            activeElements.find((el) => el.id === selectedCertElementId) ||
            activeElements[0] ||
            null;
          const hasEveryoneBeforeOtherRule = certificateTypes.some(
            (ct, idx) => ct.rule.kind === 'everyone' && idx < certificateTypes.length - 1
          );
          const hasAnyTopNRule = certificateTypes.some((ct) => ct.rule.kind === 'top_n');
          const enabledFormFieldOptions = formFields.filter((f) => f.enabled);

          const updateActiveElements = (
            updater: (prev: CertificateElement[]) => CertificateElement[]
          ) => {
            if (activeCertType) {
              const nextEls = updater(activeElements);
              setCertificateTypes((prev) =>
                prev.map((ct) =>
                  ct.id === activeCertType.id ? { ...ct, elements: nextEls } : ct
                )
              );
              if (certificateTypes[0]?.id === activeCertType.id) {
                setCertificateElements(nextEls);
              }
            } else {
              setCertificateElements((prev) => updater(prev));
            }
            markDirty();
          };

          const updateActiveCertType = (updater: (ct: CertificateType) => CertificateType) => {
            if (!activeCertType) return;
            setCertificateTypes((prev) =>
              prev.map((ct) => (ct.id === activeCertType.id ? updater(ct) : ct))
            );
            markDirty();
          };

          const handleAddElement = (elType: CertificateElementType) => {
            const newEl = createDefaultCertificateElement(
              elType,
              generateId('cel')
            );
            updateActiveElements((prev) => [...prev, newEl]);
            setSelectedCertElementId(newEl.id);
          };

          const handleAddCertificateType = () => {
            const newId = generateId('ct');
            const newType: CertificateType = {
              id: newId,
              name:
                certificateTypes.length === 0
                  ? 'Certificate of Outstanding Performance'
                  : `Certificate Type ${certificateTypes.length + 1}`,
              designMode: 'elements',
              elements: buildDefaultCertificateElements(
                'custom',
                certificateTypes.length === 0
                  ? 'Certificate of Outstanding Performance'
                  : 'Certificate of Achievement'
              ),
              rule:
                certificateTypes.length === 0
                  ? { kind: 'top_n', value: 10 }
                  : { kind: 'everyone' },
            };
            setCertificateTypes((prev) => [...prev, newType]);
            setSelectedCertTypeId(newId);
            setSelectedCertElementId(newType.elements[0]?.id ?? null);
            if (certificateTypes.length === 0) {
              setCertificateElements(newType.elements);
              setCertificatesReleased(false);
            }
            markDirty();
          };

          const handleLoadTop10Preset = () => {
            const outstandingId = generateId('ct');
            const participationId = generateId('ct');
            const outstandingElements = buildDefaultCertificateElements(
              'custom',
              'Certificate of Outstanding Performance'
            );
            outstandingElements.push(
              createDefaultCertificateElement('rank', generateId('cel'), {
                x: 50,
                y: 69,
                fontSize: 18,
                color: '#9A6B21',
              })
            );
            const participationElements = buildDefaultCertificateElements(
              'custom',
              'Certificate of Participation'
            );

            const presetTypes: CertificateType[] = [
              {
                id: outstandingId,
                name: 'Certificate of Outstanding Performance',
                designMode: 'elements',
                elements: outstandingElements,
                rule: { kind: 'top_n', value: 10 },
              },
              {
                id: participationId,
                name: 'Certificate of Participation',
                designMode: 'elements',
                elements: participationElements,
                rule: { kind: 'everyone' },
              },
            ];
            setCertificateEnabled(true);
            setCertificateTypes(presetTypes);
            setCertificateElements(outstandingElements);
            setSelectedCertTypeId(outstandingId);
            setSelectedCertElementId(outstandingElements[0]?.id ?? null);
            setCertificatesReleased(false);
            markDirty();
          };

          const detectForUrl = async (url: string, targetTypeId?: string) => {
            const clean = url.trim();
            if (!clean || !isSafeImageSource(clean)) {
              setLineDetectStatus(null);
              return;
            }
            setDetectingNameLine(true);
            try {
              const res = await detectCertificateNameLine(clean);
              if (res.found) {
                if (targetTypeId) {
                  setCertificateTypes((prev) =>
                    prev.map((ct) =>
                      ct.id === targetTypeId
                        ? {
                            ...ct,
                            namePos: res.pos,
                            elements: ct.elements.map((el) =>
                              el.type === 'student_name'
                                ? {
                                    ...el,
                                    x: res.pos.x,
                                    y: Math.max(8, Math.round((res.pos.y - 2) * 10) / 10),
                                    width: res.pos.width,
                                  }
                                : el
                            ),
                          }
                        : ct
                    )
                  );
                } else {
                  setCertificateNamePos(res.pos);
                  setCertificateDesign((prev) => ({
                    ...prev,
                    namePosition: {
                      x: Math.round(res.pos.x),
                      y: Math.round(res.pos.y),
                    },
                  }));
                }
                setLineDetectStatus({
                  type: 'found',
                  message: `Name line detected automatically (${res.pos.x}% across, ${res.pos.y}% down, width ${res.pos.width}%). Check the red marker or tap the image to adjust.`,
                });
                markDirty();
              } else if (res.reason === 'cors') {
                setLineDetectStatus({
                  type: 'cors',
                  message:
                    'Could not scan this external link for lines due to website CORS rules. Tap the small preview image once to place the name manually, or upload the PNG/JPG file directly.',
                });
              } else {
                setLineDetectStatus({
                  type: 'not_found',
                  message:
                    'No horizontal name line was found. Tap anywhere on the small template preview below once to set where the student name should go.',
                });
              }
            } finally {
              setDetectingNameLine(false);
            }
          };

          const sampleData = {
            studentName: sampleCertName.trim() || 'Aarav Sharma',
            quizTitle: title.trim() || 'Sample Assessment',
            scoreText: '18 / 20',
            percentText: '90%',
            rankText: sampleCertRank,
            dateText: formatCertificateDate(new Date()),
            certificateId: generateCertificateId(quizId || 'preview', 'sample-1'),
            organiserName: activeDesign.organiserName,
          };

          return (
          <section
            key="tab-certificate"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ql-page-enter"
          >
            {/* Left Controls */}
            <div className="lg:col-span-6 space-y-5">
              {/* Activation & Release Settings */}
              <div className="ql-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Certificate Settings
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Build custom certificate layouts with the Element Picker and rule-based
                      certificate types.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCertificateDesign(DEFAULT_CERTIFICATE_DESIGN);
                      setCertificateTemplateUrl('');
                      setCertificateNamePos(DEFAULT_CERTIFICATE_NAME_POS);
                      setCertificateElements([]);
                      setCertificateTypes([]);
                      setSelectedCertTypeId(null);
                      setSelectedCertElementId(null);
                      setCertificatesReleased(true);
                      setLineDetectStatus(null);
                      markDirty();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset all
                  </button>
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80">
                  <SettingsSwitchRow
                    id="cert-offer-switch"
                    label="Offer certificate"
                    help="Automatically award matching certificates when students submit and qualify."
                    checked={certificateEnabled}
                    onChange={(checked) => {
                      setCertificateEnabled(checked);
                      markDirty();
                    }}
                  />

                  <SettingsSwitchRow
                    id="cert-release-switch"
                    label="Release certificates"
                    help="Allow qualifying students to download certificates from their result screen. Keep off until you grade and issue final Top N ranks."
                    checked={certificatesReleased}
                    note={
                      hasAnyTopNRule && !certificatesReleased
                        ? 'Held until you click "Generate certificates" on the Responses page and turn Release certificates on.'
                        : undefined
                    }
                    onChange={(checked) => {
                      setCertificatesReleased(checked);
                      markDirty();
                    }}
                  />

                  {certificateTypes.length === 0 && (
                    <div className="py-4 space-y-2">
                      <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Default qualification rule (add Certificate Types below for Top N &amp;
                        multi-tier rules)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'passed', label: 'Only passed students' },
                            { id: 'everyone', label: 'Everyone who submits' },
                          ] as const
                        ).map((opt) => {
                          const selected = certificateRule === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setCertificateRule(opt.id);
                                markDirty();
                              }}
                              aria-pressed={selected}
                              className={`py-2.5 px-3 min-h-[40px] text-xs font-semibold rounded-lg border transition-colors ${
                                selected
                                  ? 'ql-btn-primary !rounded-lg'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Certificate Types & Priority Rules */}
              <div className="ql-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Certificate Types &amp; Rules
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Checked top-to-bottom. First matching type wins; students matching none get
                      no certificate.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadTop10Preset}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-950"
                    >
                      Top 10 + Everyone Preset
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCertificateType}
                      className="ql-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Type
                    </button>
                  </div>
                </div>

                {hasEveryoneBeforeOtherRule && (
                  <p className="text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                    Warning: An &ldquo;Everyone who submits&rdquo; rule sits above another rule, so
                    it will match every student first. Move specific rules (like Top 10) above
                    &ldquo;Everyone&rdquo;.
                  </p>
                )}

                {certificateTypes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <p>
                      No certificate types added yet. Add types to award different certificates
                      (e.g., Top 10 Outstanding + Everyone Participation, or Class = BCA).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {certificateTypes.map((ct, idx) => {
                      const isSelected = activeCertType?.id === ct.id;
                      return (
                        <div
                          key={ct.id}
                          onClick={() => {
                            setSelectedCertTypeId(ct.id);
                            setSelectedCertElementId(ct.elements[0]?.id ?? null);
                          }}
                          className={`rounded-xl border p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-blue-500 dark:border-blue-400 bg-blue-50/40 dark:bg-blue-950/25'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                #{idx + 1}
                              </span>
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {ct.name}
                              </p>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              Rule: {describeCertificateRule(ct.rule, enabledFormFieldOptions)} ·{' '}
                              {ct.designMode === 'template' ? 'Template' : `${ct.elements.length} elements`}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Move ${ct.name} up`}
                              disabled={idx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCertificateTypes((prev) => {
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                });
                                markDirty();
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${ct.name} down`}
                              disabled={idx === certificateTypes.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCertificateTypes((prev) => {
                                  const next = [...prev];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  return next;
                                });
                                markDirty();
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${ct.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const remaining = certificateTypes.filter((t) => t.id !== ct.id);
                                setCertificateTypes(remaining);
                                if (selectedCertTypeId === ct.id) {
                                  setSelectedCertTypeId(remaining[0]?.id ?? null);
                                  setSelectedCertElementId(
                                    remaining[0]?.elements?.[0]?.id ?? null
                                  );
                                }
                                markDirty();
                              }}
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeCertType && (
                  <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="cert-type-name"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Type Name
                        </label>
                        <input
                          id="cert-type-name"
                          type="text"
                          maxLength={120}
                          value={activeCertType.name}
                          onChange={(e) =>
                            updateActiveCertType((ct) => ({ ...ct, name: e.target.value }))
                          }
                          className={smallInputClass}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="cert-type-rule-kind"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Qualification Rule
                        </label>
                        <select
                          id="cert-type-rule-kind"
                          value={activeCertType.rule.kind}
                          onChange={(e) => {
                            const nextKind = e.target.value as CertificateTypeRuleKind;
                            updateActiveCertType((ct) => ({
                              ...ct,
                              rule:
                                nextKind === 'min_score'
                                  ? { kind: 'min_score', value: ct.rule.value ?? 10 }
                                  : nextKind === 'min_percent'
                                  ? { kind: 'min_percent', value: ct.rule.value ?? 75 }
                                  : nextKind === 'top_n'
                                  ? { kind: 'top_n', value: ct.rule.value ?? 10 }
                                  : nextKind === 'field_match'
                                  ? {
                                      kind: 'field_match',
                                      fieldKey:
                                        ct.rule.fieldKey ||
                                        enabledFormFieldOptions.find((f) => f.key !== 'email')
                                          ?.key ||
                                        'class',
                                      fieldValue: ct.rule.fieldValue || '',
                                    }
                                  : { kind: nextKind },
                            }));
                            if (nextKind === 'top_n') {
                              setCertificatesReleased(false);
                            }
                          }}
                          className={smallInputClass}
                        >
                          <option value="everyone">Everyone who submits</option>
                          <option value="passed">Passed students only</option>
                          <option value="min_score">Score at least</option>
                          <option value="min_percent">Percentage at least (%)</option>
                          <option value="top_n">Top N by rank (e.g. Top 10)</option>
                          <option value="field_match">Respondent field match</option>
                        </select>
                      </div>
                    </div>

                    {(activeCertType.rule.kind === 'min_score' ||
                      activeCertType.rule.kind === 'min_percent' ||
                      activeCertType.rule.kind === 'top_n') && (
                      <div>
                        <label
                          htmlFor="cert-type-rule-value"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          {activeCertType.rule.kind === 'top_n'
                            ? 'Top N ranks (e.g. 10 for rank 1 to 10)'
                            : activeCertType.rule.kind === 'min_percent'
                            ? 'Minimum percentage (%)'
                            : 'Minimum score'}
                        </label>
                        <input
                          id="cert-type-rule-value"
                          type="number"
                          min={activeCertType.rule.kind === 'top_n' ? 1 : 0}
                          max={activeCertType.rule.kind === 'min_percent' ? 100 : 10000}
                          value={activeCertType.rule.value ?? 10}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateActiveCertType((ct) => ({
                              ...ct,
                              rule: {
                                ...ct.rule,
                                value: Number.isFinite(val) ? val : 0,
                              },
                            }));
                          }}
                          className={smallInputClass}
                        />
                      </div>
                    )}

                    {activeCertType.rule.kind === 'field_match' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="cert-type-field-key"
                            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                          >
                            Respondent field
                          </label>
                          <select
                            id="cert-type-field-key"
                            value={activeCertType.rule.fieldKey || 'class'}
                            onChange={(e) =>
                              updateActiveCertType((ct) => ({
                                ...ct,
                                rule: { ...ct.rule, fieldKey: e.target.value },
                              }))
                            }
                            className={smallInputClass}
                          >
                            {formFields.map((ff) => (
                              <option key={ff.id} value={ff.key}>
                                {ff.label} ({ff.key})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="cert-type-field-val"
                            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                          >
                            Equals value (case-insensitive)
                          </label>
                          <input
                            id="cert-type-field-val"
                            type="text"
                            maxLength={160}
                            value={activeCertType.rule.fieldValue || ''}
                            placeholder="e.g. BCA"
                            onChange={(e) =>
                              updateActiveCertType((ct) => ({
                                ...ct,
                                rule: { ...ct.rule, fieldValue: e.target.value },
                              }))
                            }
                            className={smallInputClass}
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Design Source for &ldquo;{activeCertType.name}&rdquo;
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'elements', label: 'Built-in + Elements' },
                            { id: 'template', label: 'Uploaded Template' },
                          ] as const
                        ).map((modeOpt) => {
                          const selected =
                            modeOpt.id === 'template'
                              ? activeCertType.designMode === 'template'
                              : activeCertType.designMode !== 'template';
                          return (
                            <button
                              key={modeOpt.id}
                              type="button"
                              onClick={() =>
                                updateActiveCertType((ct) => ({
                                  ...ct,
                                  designMode: modeOpt.id,
                                }))
                              }
                              aria-pressed={selected}
                              className={`py-2 px-3 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                                selected
                                  ? 'ql-btn-primary !rounded-lg'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              {modeOpt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Element Picker */}
              <div className="ql-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Element Picker
                      {activeCertType ? ` · ${activeCertType.name}` : ''}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Add, remove, style, and position any elements on the certificate. Drag directly
                      on the preview or use the controls below.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const starter = buildDefaultCertificateElements(
                          activeTemplateUrl ? 'template' : 'custom',
                          activeCertType?.name || certificateDesign.titleText
                        );
                        updateActiveElements(() => starter);
                        setSelectedCertElementId(starter[0]?.id ?? null);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      Starter layout
                    </button>
                    {activeElements.length > 0 && !activeCertType && (
                      <button
                        type="button"
                        onClick={() => {
                          updateActiveElements(() => []);
                          setSelectedCertElementId(null);
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        Classic mode
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Add element
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CERTIFICATE_ELEMENT_CATALOG.map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => handleAddElement(item.type)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeElements.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Placed elements ({activeElements.length})
                    </span>
                    <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                      {activeElements.map((el) => {
                        const catalogSpec = CERTIFICATE_ELEMENT_CATALOG.find(
                          (c) => c.type === el.type
                        );
                        const isSelected = selectedElement?.id === el.id;
                        return (
                          <div
                            key={el.id}
                            onClick={() => setSelectedCertElementId(el.id)}
                            className={`rounded-lg px-3 py-2 border flex items-center justify-between gap-2 cursor-pointer text-xs ${
                              isSelected
                                ? 'border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/30'
                                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {catalogSpec?.label || el.type}
                              </span>
                              {el.type === 'custom_text' && el.text && (
                                <span className="ml-2 text-slate-500 dark:text-slate-400 truncate">
                                  &ldquo;{el.text}&rdquo;
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                {Math.round(el.x)}%, {Math.round(el.y)}%
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${catalogSpec?.label || el.type}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const next = activeElements.filter((item) => item.id !== el.id);
                                  updateActiveElements(() => next);
                                  if (selectedCertElementId === el.id) {
                                    setSelectedCertElementId(next[0]?.id ?? null);
                                  }
                                }}
                                className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedElement && (
                  <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Edit Selected:{' '}
                        {CERTIFICATE_ELEMENT_CATALOG.find((c) => c.type === selectedElement.type)
                          ?.label || selectedElement.type}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Nudge selected element left"
                          onClick={() =>
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id
                                  ? { ...item, x: Math.max(5, Math.round((item.x - 1) * 10) / 10) }
                                  : item
                              )
                            )
                          }
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Nudge selected element up"
                          onClick={() =>
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id
                                  ? { ...item, y: Math.max(5, Math.round((item.y - 1) * 10) / 10) }
                                  : item
                              )
                            )
                          }
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Nudge selected element down"
                          onClick={() =>
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id
                                  ? { ...item, y: Math.min(95, Math.round((item.y + 1) * 10) / 10) }
                                  : item
                              )
                            )
                          }
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Nudge selected element right"
                          onClick={() =>
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id
                                  ? { ...item, x: Math.min(95, Math.round((item.x + 1) * 10) / 10) }
                                  : item
                              )
                            )
                          }
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {(selectedElement.type === 'custom_text' ||
                      selectedElement.type === 'organiser_name') && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="cert-el-text"
                            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                          >
                            {selectedElement.type === 'organiser_name'
                              ? 'Organiser override text (optional)'
                              : 'Text content'}
                          </label>
                          {selectedElement.type === 'custom_text' && (
                            <div className="flex flex-wrap gap-1">
                              {[
                                '{name}',
                                '{quiz}',
                                '{score}',
                                '{percent}',
                                '{rank}',
                                '{date}',
                                '{id}',
                                '{organiser}',
                              ].map((token) => (
                                <button
                                  key={token}
                                  type="button"
                                  onClick={() =>
                                    updateActiveElements((prev) =>
                                      prev.map((item) =>
                                        item.id === selectedElement.id
                                          ? {
                                              ...item,
                                              text: item.text ? `${item.text} ${token}` : token,
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded"
                                >
                                  {token}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          id="cert-el-text"
                          type="text"
                          maxLength={400}
                          value={selectedElement.text ?? ''}
                          placeholder={
                            selectedElement.type === 'organiser_name'
                              ? activeDesign.organiserName || 'Uses Organiser name below'
                              : 'Enter text...'
                          }
                          onChange={(e) =>
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id
                                  ? { ...item, text: e.target.value }
                                  : item
                              )
                            )
                          }
                          className={smallInputClass}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label
                          htmlFor="cert-el-x"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          X (%)
                        </label>
                        <input
                          id="cert-el-x"
                          type="number"
                          min={5}
                          max={95}
                          step={0.5}
                          value={selectedElement.x}
                          onChange={(e) => {
                            const val = Math.max(5, Math.min(95, Number(e.target.value) || 50));
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id ? { ...item, x: val } : item
                              )
                            );
                          }}
                          className={smallInputClass}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cert-el-y"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Y (%)
                        </label>
                        <input
                          id="cert-el-y"
                          type="number"
                          min={5}
                          max={95}
                          step={0.5}
                          value={selectedElement.y}
                          onChange={(e) => {
                            const val = Math.max(5, Math.min(95, Number(e.target.value) || 50));
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id ? { ...item, y: val } : item
                              )
                            );
                          }}
                          className={smallInputClass}
                        />
                      </div>

                      <div className="col-span-2">
                        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Quick Position
                        </span>
                        <div className="grid grid-cols-6 gap-1">
                          {(
                            [
                              { label: 'Top', apply: { y: 18 } },
                              { label: 'Mid', apply: { y: 50 } },
                              { label: 'Bot', apply: { y: 84 } },
                              { label: 'L', apply: { x: 16, align: 'left' as QuizTextAlign } },
                              { label: 'C', apply: { x: 50, align: 'center' as QuizTextAlign } },
                              { label: 'R', apply: { x: 84, align: 'right' as QuizTextAlign } },
                            ] as const
                          ).map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                updateActiveElements((prev) =>
                                  prev.map((item) =>
                                    item.id === selectedElement.id
                                      ? { ...item, ...preset.apply }
                                      : item
                                  )
                                )
                              }
                              className="py-2 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <CircularColorField
                        id="cert-el-color"
                        label="Element Color"
                        hexAriaLabel="Selected element color hex"
                        value={selectedElement.color}
                        onChange={(hex) =>
                          updateActiveElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id ? { ...item, color: hex } : item
                            )
                          )
                        }
                      />

                      <div className="space-y-2">
                        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Style &amp; Alignment
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            aria-pressed={selectedElement.bold}
                            onClick={() =>
                              updateActiveElements((prev) =>
                                prev.map((item) =>
                                  item.id === selectedElement.id
                                    ? { ...item, bold: !item.bold }
                                    : item
                                )
                              )
                            }
                            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                              selectedElement.bold
                                ? 'ql-btn-primary !rounded-lg'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <Bold className="w-3.5 h-3.5" />
                            Bold
                          </button>
                          <button
                            type="button"
                            aria-pressed={selectedElement.italic}
                            onClick={() =>
                              updateActiveElements((prev) =>
                                prev.map((item) =>
                                  item.id === selectedElement.id
                                    ? { ...item, italic: !item.italic }
                                    : item
                                )
                              )
                            }
                            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                              selectedElement.italic
                                ? 'ql-btn-primary !rounded-lg'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <Italic className="w-3.5 h-3.5" />
                            Italic
                          </button>
                          {(['left', 'center', 'right'] as const).map((al) => {
                            const Icon =
                              al === 'left'
                                ? AlignLeft
                                : al === 'center'
                                ? AlignCenter
                                : AlignRight;
                            const active = selectedElement.align === al;
                            return (
                              <button
                                key={al}
                                type="button"
                                aria-label={`Align ${al}`}
                                aria-pressed={active}
                                onClick={() =>
                                  updateActiveElements((prev) =>
                                    prev.map((item) =>
                                      item.id === selectedElement.id ? { ...item, align: al } : item
                                    )
                                  )
                                }
                                className={`p-2 rounded-lg border ${
                                  active
                                    ? 'ql-btn-primary !rounded-lg'
                                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                          <span>Font Size</span>
                          <span className="font-mono tabular-nums">
                            {selectedElement.fontSize}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={72}
                          value={selectedElement.fontSize}
                          onChange={(e) => {
                            const nextSize = Number(e.target.value) || 20;
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id
                                  ? { ...item, fontSize: nextSize }
                                  : item
                              )
                            );
                          }}
                          className="w-full accent-slate-900 dark:accent-blue-400"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                          <span>Max Width</span>
                          <span className="font-mono tabular-nums">
                            {Math.round(selectedElement.width ?? 50)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={92}
                          value={Math.round(selectedElement.width ?? 50)}
                          onChange={(e) => {
                            const nextW = Number(e.target.value) || 50;
                            updateActiveElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id ? { ...item, width: nextW } : item
                              )
                            );
                          }}
                          className="w-full accent-slate-900 dark:accent-blue-400"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Template Upload & Auto Line Detection */}
              {(!activeCertType || activeCertType.designMode === 'template') && (
              <div className="ql-card p-5 sm:p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Certificate Template {activeCertType ? `(${activeCertType.name})` : '(Optional)'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Upload a landscape PNG or JPG (resized up to 1600 px wide and saved inside the
                    quiz).
                  </p>
                </div>

                <ImageFieldControl
                  id="cert-template-upload"
                  label="Upload certificate template"
                  value={activeTemplateUrl}
                  onChange={(nextUrl) => {
                    const clean = nextUrl.trim();
                    if (activeCertType) {
                      updateActiveCertType((ct) => ({
                        ...ct,
                        designMode: clean ? 'template' : 'elements',
                        templateUrl: clean,
                      }));
                      if (clean) {
                        void detectForUrl(clean, activeCertType.id);
                      } else {
                        setLineDetectStatus(null);
                      }
                    } else {
                      setCertificateTemplateUrl(clean);
                      setCertificateDesign((prev) => ({
                        ...prev,
                        designMode: clean ? 'template' : 'custom',
                        templateImageUrl: clean,
                      }));
                      if (clean) {
                        void detectForUrl(clean);
                      } else {
                        setLineDetectStatus(null);
                      }
                      markDirty();
                    }
                  }}
                  maxWidth={1600}
                  placeholder="https://... or upload a landscape PNG/JPG template"
                  onUploadStateChange={handleUploadStateChange}
                />

                {activeTemplateUrl && isSafeImageSource(activeTemplateUrl) && (
                  <div className="space-y-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Name Line Placement
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Red marker shows the detected line. Tap the small preview to move it
                          manually.
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={detectingNameLine}
                        onClick={() => detectForUrl(activeTemplateUrl, activeCertType?.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
                      >
                        {detectingNameLine ? (
                          <InlineSpinner className="w-3.5 h-3.5" />
                        ) : (
                          <ScanSearch className="w-3.5 h-3.5" />
                        )}
                        {detectingNameLine ? 'Detecting...' : 'Detect line again'}
                      </button>
                    </div>

                    {lineDetectStatus && (
                      <p
                        role="status"
                        className={`text-xs rounded-lg px-3 py-2 border ${
                          lineDetectStatus.type === 'found'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900'
                            : lineDetectStatus.type === 'info'
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-900'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-900'
                        }`}
                      >
                        {lineDetectStatus.message}
                      </p>
                    )}

                    {/* Small clickable template preview with red marker */}
                    <div className="space-y-1.5">
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label="Tap template preview to place student name position"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (rect.width <= 0 || rect.height <= 0) return;
                          const xPct =
                            Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
                          const yPct =
                            Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
                          const clamped = sanitizeCertificateNamePos({
                            x: xPct,
                            y: yPct,
                            width: activeNamePos.width,
                          });
                          if (activeCertType) {
                            updateActiveCertType((ct) => ({
                              ...ct,
                              namePos: clamped,
                              elements: ct.elements.map((el) =>
                                el.type === 'student_name'
                                  ? {
                                      ...el,
                                      x: clamped.x,
                                      y: Math.max(8, Math.round((clamped.y - 2) * 10) / 10),
                                      width: clamped.width,
                                    }
                                  : el
                              ),
                            }));
                          } else {
                            setCertificateNamePos(clamped);
                            setCertificateDesign((prev) => ({
                              ...prev,
                              namePosition: {
                                x: Math.round(clamped.x),
                                y: Math.round(clamped.y),
                              },
                            }));
                            markDirty();
                          }
                          setLineDetectStatus({
                            type: 'info',
                            message: `Name position set manually at ${clamped.x}% horizontal, ${clamped.y}% vertical.`,
                          });
                        }}
                        className="relative w-full max-w-sm mx-auto aspect-[1123/794] rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 bg-white cursor-crosshair shadow-xs"
                      >
                        <SafeImage
                          src={activeTemplateUrl}
                          alt="Small template preview with red name marker"
                          className="w-full h-full object-cover pointer-events-none select-none"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute pointer-events-none"
                          style={{
                            left: `${activeNamePos.x}%`,
                            top: `${activeNamePos.y}%`,
                            width: `${activeNamePos.width}%`,
                            transform: 'translate(-50%, 0%)',
                          }}
                        >
                          <div className="border-t-[3px] border-red-500 w-full shadow-xs" />
                          <span className="block -mt-6 mx-auto w-fit px-1.5 py-0.5 rounded bg-red-600/90 text-white text-[10px] font-semibold whitespace-nowrap shadow-xs">
                            Name sits here
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                        Position: {activeNamePos.x}% X, {activeNamePos.y}% Y · Line width{' '}
                        {activeNamePos.width}%
                      </p>
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* Branding, Font, Background & Border */}
              <div className="ql-card p-5 sm:p-6 space-y-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Branding, Font &amp; Background
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="cert-font-family"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Font Family
                    </label>
                    <select
                      id="cert-font-family"
                      value={certificateDesign.fontFamily}
                      onChange={(e) => {
                        setCertificateDesign((prev) => ({
                          ...prev,
                          fontFamily: e.target.value as QuizFontFamily,
                        }));
                        markDirty();
                      }}
                      className={smallInputClass}
                    >
                      {FONT_FAMILY_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cert-organiser-name"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Organiser name (optional)
                    </label>
                    <input
                      id="cert-organiser-name"
                      type="text"
                      maxLength={120}
                      value={certificateDesign.organiserName}
                      onChange={(e) => {
                        setCertificateDesign((prev) => ({ ...prev, organiserName: e.target.value }));
                        markDirty();
                      }}
                      placeholder="e.g. Dr. Kavita Rao"
                      className={smallInputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ImageFieldControl
                    id="cert-logo-image"
                    label="Logo (optional)"
                    value={certificateDesign.logoUrl}
                    onChange={(nextUrl) => {
                      setCertificateDesign((prev) => ({ ...prev, logoUrl: nextUrl }));
                      markDirty();
                    }}
                    maxWidth={800}
                    onUploadStateChange={handleUploadStateChange}
                  />
                  <ImageFieldControl
                    id="cert-signature-image"
                    label="Signature image (optional)"
                    value={certificateDesign.signatureUrl}
                    onChange={(nextUrl) => {
                      setCertificateDesign((prev) => ({ ...prev, signatureUrl: nextUrl }));
                      markDirty();
                    }}
                    maxWidth={600}
                    onUploadStateChange={handleUploadStateChange}
                  />
                </div>

                {!activeTemplateUrl && (
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-4">
                    <div>
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                        Background Style
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'solid', label: 'Solid Color' },
                            { id: 'gradient', label: 'Gradient' },
                            { id: 'image', label: 'Image' },
                          ] as const
                        ).map((bgOpt) => {
                          const selected = certificateDesign.backgroundType === bgOpt.id;
                          return (
                            <button
                              key={bgOpt.id}
                              type="button"
                              onClick={() => {
                                setCertificateDesign((prev) => ({
                                  ...prev,
                                  backgroundType: bgOpt.id as CertificateBackgroundType,
                                }));
                                markDirty();
                              }}
                              aria-pressed={selected}
                              className={`py-2 px-3 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                                selected
                                  ? 'ql-btn-primary !rounded-lg'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              {bgOpt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {certificateDesign.backgroundType === 'solid' && (
                      <CircularColorField
                        id="cert-bg-solid"
                        label="Background Color"
                        hexAriaLabel="Certificate background color hex"
                        value={certificateDesign.backgroundColor}
                        onChange={(hex) => {
                          setCertificateDesign((prev) => ({ ...prev, backgroundColor: hex }));
                          markDirty();
                        }}
                      />
                    )}

                    {certificateDesign.backgroundType === 'gradient' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <CircularColorField
                          id="cert-bg-grad-start"
                          label="Gradient Start"
                          hexAriaLabel="Certificate gradient start hex"
                          value={certificateDesign.gradientStartColor}
                          onChange={(hex) => {
                            setCertificateDesign((prev) => ({ ...prev, gradientStartColor: hex }));
                            markDirty();
                          }}
                        />
                        <CircularColorField
                          id="cert-bg-grad-end"
                          label="Gradient End"
                          hexAriaLabel="Certificate gradient end hex"
                          value={certificateDesign.gradientEndColor}
                          onChange={(hex) => {
                            setCertificateDesign((prev) => ({ ...prev, gradientEndColor: hex }));
                            markDirty();
                          }}
                        />
                      </div>
                    )}

                    {certificateDesign.backgroundType === 'image' && (
                      <ImageFieldControl
                        id="cert-bg-image"
                        label="Background Image"
                        value={certificateDesign.backgroundImageUrl}
                        onChange={(nextUrl) => {
                          setCertificateDesign((prev) => ({ ...prev, backgroundImageUrl: nextUrl }));
                          markDirty();
                        }}
                        maxWidth={1600}
                        onUploadStateChange={handleUploadStateChange}
                      />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <CircularColorField
                        id="cert-border-color"
                        label="Border Color"
                        hexAriaLabel="Certificate border color hex"
                        value={certificateDesign.borderColor}
                        onChange={(hex) => {
                          setCertificateDesign((prev) => ({ ...prev, borderColor: hex }));
                          markDirty();
                        }}
                      />
                      <div>
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                          <span>Border Width</span>
                          <span className="font-mono tabular-nums">
                            {certificateDesign.borderWidth}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={1}
                          value={certificateDesign.borderWidth}
                          aria-label="Certificate border width"
                          onChange={(e) => {
                            setCertificateDesign((prev) => ({
                              ...prev,
                              borderWidth: Number(e.target.value) || 0,
                            }));
                            markDirty();
                          }}
                          className="w-full accent-slate-900 dark:accent-blue-400"
                        />
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                        Corner Style
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'square', label: 'Square' },
                            { id: 'rounded', label: 'Rounded' },
                            { id: 'ornate', label: 'Ornate Double' },
                          ] as const
                        ).map((cOpt) => {
                          const selected = certificateDesign.cornerStyle === cOpt.id;
                          return (
                            <button
                              key={cOpt.id}
                              type="button"
                              onClick={() => {
                                setCertificateDesign((prev) => ({
                                  ...prev,
                                  cornerStyle: cOpt.id as CertificateCornerStyle,
                                }));
                                markDirty();
                              }}
                              aria-pressed={selected}
                              className={`py-2 px-3 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors ${
                                selected
                                  ? 'ql-btn-primary !rounded-lg'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              {cOpt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {activeElements.length === 0 && !activeTemplateUrl && (
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Classic Fallback Title &amp; Body (used when no Element Picker items are
                      added)
                    </span>
                    <input
                      id="cert-title-input"
                      type="text"
                      maxLength={160}
                      value={certificateDesign.titleText}
                      onChange={(e) => {
                        setCertificateDesign((prev) => ({ ...prev, titleText: e.target.value }));
                        markDirty();
                      }}
                      placeholder="Certificate of Achievement"
                      className={smallInputClass}
                    />
                    <input
                      id="cert-subtitle-input"
                      type="text"
                      maxLength={240}
                      value={certificateDesign.subtitleText}
                      onChange={(e) => {
                        setCertificateDesign((prev) => ({ ...prev, subtitleText: e.target.value }));
                        markDirty();
                      }}
                      placeholder="This certificate is proudly presented to"
                      className={smallInputClass}
                    />
                    <textarea
                      id="cert-body-input"
                      rows={2}
                      maxLength={600}
                      value={certificateDesign.bodyText}
                      onChange={(e) => {
                        setCertificateDesign((prev) => ({ ...prev, bodyText: e.target.value }));
                        markDirty();
                      }}
                      className={smallInputClass}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right Sticky Live Preview */}
            <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-36">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Live A4 Preview
                  {activeCertType ? ` · ${activeCertType.name}` : ''} (click or drag elements)
                </p>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                    certificateEnabled
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {certificateEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="cert-sample-name" className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  Preview:
                </label>
                <input
                  id="cert-sample-name"
                  type="text"
                  value={sampleCertName}
                  maxLength={80}
                  onChange={(e) => setSampleCertName(e.target.value)}
                  placeholder="Student Name"
                  className="flex-1 min-w-[140px] px-2.5 py-1 text-xs bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/35"
                />
                <input
                  type="text"
                  aria-label="Preview sample rank"
                  value={sampleCertRank}
                  maxLength={12}
                  onChange={(e) => setSampleCertRank(e.target.value)}
                  className="w-16 px-2 py-1 text-xs font-mono text-center bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setSampleCertName('Aarav Sharma')}
                  className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Short
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSampleCertName('Bartholomew Alexander Montgomery-Fitzwilliam III')
                  }
                  className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Long
                </button>
              </div>

              <CertificatePreview
                design={activeDesign}
                templateUrl={activeTemplateUrl}
                namePos={activeNamePos}
                elements={activeElements}
                showNameMarker={Boolean(activeTemplateUrl || activeElements.some((e) => e.type === 'student_name'))}
                isBuilderPreview
                data={sampleData}
                interactiveTarget={activeCertTarget}
                interactiveElementId={selectedElement?.id ?? null}
                onSelectElement={(id) => setSelectedCertElementId(id)}
                onMoveElement={(id, nextPos) => {
                  updateActiveElements((prev) =>
                    prev.map((item) =>
                      item.id === id ? { ...item, x: nextPos.x, y: nextPos.y } : item
                    )
                  );
                }}
                onSelectTarget={(target) => setActiveCertTarget(target)}
                onSelectPosition={(target, nextPos) => {
                  if (activeTemplateUrl && target === 'name') {
                    if (activeCertType) {
                      updateActiveCertType((ct) => ({
                        ...ct,
                        namePos: sanitizeCertificateNamePos({
                          x: nextPos.x,
                          y: nextPos.y,
                          width: activeNamePos.width,
                        }),
                      }));
                    } else {
                      setCertificateNamePos((prev) =>
                        sanitizeCertificateNamePos({
                          x: nextPos.x,
                          y: nextPos.y,
                          width: prev.width,
                        })
                      );
                      markDirty();
                    }
                    return;
                  }
                  const map = {
                    title: 'titlePosition',
                    name: 'namePosition',
                    score: 'scorePosition',
                    date: 'datePosition',
                    id: 'idPosition',
                    signature: 'signaturePosition',
                  } as const;
                  const key = map[target];
                  setCertificateDesign((prev) => ({
                    ...prev,
                    [key]: nextPos,
                  }));
                  markDirty();
                }}
                allowExpand
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Certificates are generated in the browser as A4 landscape PDFs (no Firebase Storage
                  used).
                </p>
                <button
                  type="button"
                  disabled={downloadingSampleCert}
                  onClick={async () => {
                    setDownloadingSampleCert(true);
                    setSampleCertNotice(null);
                    try {
                      const res = await downloadCertificatePdf(
                        activeDesign,
                        sampleData,
                        `${activeCertType?.name || title || 'certificate'}-sample`,
                        {
                          templateUrl: activeTemplateUrl,
                          namePos: activeNamePos,
                          elements: activeElements,
                        }
                      );
                      if (res.skippedExternalImages.length > 0) {
                        setSampleCertNotice(
                          `Note: ${res.skippedExternalImages.join(', ')} could not be embedded in the PDF due to external site CORS restrictions. Upload images directly for guaranteed PDF embedding.`
                        );
                      }
                    } catch (err) {
                      setSampleCertNotice(
                        err instanceof Error ? err.message : 'Unable to generate PDF preview.'
                      );
                    } finally {
                      setDownloadingSampleCert(false);
                    }
                  }}
                  className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] text-xs font-semibold shrink-0 disabled:opacity-60"
                >
                  {downloadingSampleCert ? (
                    <InlineSpinner className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {downloadingSampleCert ? 'Generating PDF...' : 'Download Sample PDF'}
                </button>
              </div>

              {sampleCertNotice && (
                <p
                  role="status"
                  className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2"
                >
                  {sampleCertNotice}
                </p>
              )}
            </div>
          </section>
          );
        })()}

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
