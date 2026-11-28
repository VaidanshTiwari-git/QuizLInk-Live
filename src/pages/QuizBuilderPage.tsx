import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  Plus,
  Rocket,
  Save,
  Share2,
  Trash2,
} from 'lucide-react';
import { ImageFieldControl } from '../components/ImageFieldControl';
import { Navbar } from '../components/Navbar';
import { OwnerBackButton } from '../components/OwnerBackButton';
import { SafeImage } from '../components/SafeImage';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useAuth } from '../firebase/authContext';
import {
  DEFAULT_THEME,
  getQuizBuilderData,
  publishQuiz,
  saveQuizDraft,
} from '../firebase/quizService';
import {
  EditableQuestion,
  FormFieldDoc,
  FormFieldType,
  QuestionType,
  QuizCardStyle,
  QuizDoc,
  QuizTheme,
} from '../types/quiz';
import { generateId, hashAccessCode } from '../utils/crypto';
import {
  fromDateTimeLocalValue,
  getReadableTextColor,
  isDarkBackground,
  isSafeImageSource,
  normalizeImageUrl,
  toDateTimeLocalValue,
} from '../utils/format';
import { deleteStorageImageByUrl } from '../utils/imageUpload';

type BuilderTab = 'details' | 'questions' | 'formFields' | 'settings' | 'theme';
const VALID_TABS: BuilderTab[] = ['details', 'questions', 'formFields', 'settings', 'theme'];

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
  const [passPercent, setPassPercent] = useState(50);
  const [tabSwitchTracking, setTabSwitchTracking] = useState(false);
  const [theme, setTheme] = useState<QuizTheme>(DEFAULT_THEME);

  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [formFields, setFormFields] = useState<FormFieldDoc[]>([]);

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
  const [allowInlineImageFallback, setAllowInlineImageFallback] = useState<boolean>(() => {
    try {
      return localStorage.getItem('quizlink_inline_image_fallback') === '1';
    } catch {
      return false;
    }
  });
  const initializedRef = useRef(false);
  const isUploadingImages = uploadingCount > 0;

  const handleUploadStateChange = useCallback((uploading: boolean) => {
    setUploadingCount((c) => Math.max(0, c + (uploading ? 1 : -1)));
  }, []);

  const handleSetInlineFallback = useCallback((enabled: boolean) => {
    setAllowInlineImageFallback(enabled);
    try {
      localStorage.setItem('quizlink_inline_image_fallback', enabled ? '1' : '0');
    } catch {
      // Ignore storage preference errors
    }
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
        setPassPercent(data.quiz.passPercent);
        setTabSwitchTracking(data.quiz.tabSwitchTracking);
        setTheme(data.quiz.theme);
        setQuestions(data.questions);
        setFormFields(data.formFields);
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
          startAt: fromDateTimeLocalValue(startAtStr),
          endAt: fromDateTimeLocalValue(endAtStr),
          timeLimitMinutes,
          attemptLimitPerEmail,
          shuffleQuestions,
          shuffleOptions,
          showScoreImmediately,
          showAnswersAfterSubmit,
          passPercent,
          accessCodeHash,
          theme,
          tabSwitchTracking,
        },
        questions,
        formFields,
        {
          ownerId: user.uid,
          status: quizMeta.status,
          currentSlug: quizMeta.slug,
          slugCustomized: quizMeta.slugCustomized,
        }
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
    passPercent,
    accessCodeHash,
    theme,
    tabSwitchTracking,
    questions,
    formFields,
  ]);

  // Autosave every 2.5 seconds after edits (paused while images are uploading)
  useEffect(() => {
    if (!isDirty || !initializedRef.current || isUploadingImages) return;
    const timer = setTimeout(() => {
      performSave();
    }, 2500);
    return () => clearTimeout(timer);
  }, [isDirty, isUploadingImages, performSave]);

  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    if (!title.trim()) errors.push('Quiz title is required.');
    if (questions.length === 0) {
      errors.push('Add at least 1 question before publishing.');
    }
    questions.forEach((q, idx) => {
      const label = `Question ${idx + 1}`;
      if (!q.text.trim()) errors.push(`${label} is missing question text.`);
      if (q.imageUrl && !isSafeImageSource(q.imageUrl)) {
        errors.push(`${label} image must be a valid http(s) URL or uploaded image.`);
      }
      if (q.type === 'short') {
        if (!q.correctText.trim()) {
          errors.push(`${label} (Short text) requires an expected answer.`);
        }
      } else {
        if (q.options.length < 2) {
          errors.push(`${label} must have at least 2 options.`);
        }
        const correctCount = q.options.filter((o) => o.isCorrect).length;
        if (correctCount === 0) {
          errors.push(`${label} must have at least 1 correct option marked.`);
        }
        if ((q.type === 'single' || q.type === 'truefalse') && correctCount > 1) {
          errors.push(`${label} (${q.type}) can only have 1 correct option.`);
        }
        if (q.options.some((o) => !o.text.trim())) {
          errors.push(`${label} has an empty option.`);
        }
      }
    });
    if (theme.logoUrl && !isSafeImageSource(theme.logoUrl)) {
      errors.push('Logo image must be a valid http(s) URL or uploaded image.');
    }
    if (theme.bannerUrl && !isSafeImageSource(theme.bannerUrl)) {
      errors.push('Banner image must be a valid http(s) URL or uploaded image.');
    }
    if (theme.backgroundImageUrl && !isSafeImageSource(theme.backgroundImageUrl)) {
      errors.push('Background image must be a valid http(s) URL or uploaded image.');
    }
    if (theme.welcomeCoverUrl && !isSafeImageSource(theme.welcomeCoverUrl)) {
      errors.push('Welcome cover image must be a valid http(s) URL or uploaded image.');
    }
    return errors;
  }, [title, questions, theme]);

  const handleApplyAccessCode = async () => {
    if (!quizId) return;
    const hash = await hashAccessCode(quizId, newAccessCode);
    setAccessCodeHash(hash);
    setNewAccessCode('');
    markDirty();
  };

  const handleClearAccessCode = () => {
    setAccessCodeHash('');
    setNewAccessCode('');
    markDirty();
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
    const removed = questions[index];
    if (removed?.imageUrl) {
      deleteStorageImageByUrl(removed.imageUrl).catch(() => undefined);
    }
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
        const isSingle = q.type === 'single' || q.type === 'truefalse';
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

  const handlePreview = async () => {
    if (!quizId) return;
    if (isDirty) {
      await performSave();
    }
    navigate(`/preview/${quizId}`);
  };

  const handlePublish = async () => {
    if (!quizId || !user || publishing || isUploadingImages) return;
    if (validationErrors.length > 0) {
      setActiveTab('questions');
      return;
    }
    setPublishing(true);
    try {
      await performSave();
      await publishQuiz(quizId, user.uid, quizMeta?.slug);
      navigate(`/quiz/${quizId}/share`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to publish quiz.');
    } finally {
      setPublishing(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <Navbar />
        <FullPageSpinner label="Loading quiz builder..." />
      </div>
    );
  }

  if (loadError || !quizMeta) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <Navbar />
        <div className="max-w-lg mx-auto p-6 mt-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-4">
          <p className="text-sm font-medium text-red-700 dark:text-red-400">
            {loadError || 'Quiz not found'}
          </p>
          <div className="flex justify-center">
            <OwnerBackButton />
          </div>
        </div>
      </div>
    );
  }

  const previewBtnText = theme.buttonTextColor || getReadableTextColor(theme.primary);
  const previewTextColor = theme.textColor || (isDarkBackground(theme.background) ? '#F8FAFC' : '#0F172A');
  const previewLightText = !isDarkBackground(previewTextColor);
  const normalizedBgImg = normalizeImageUrl(theme.backgroundImageUrl || '');
  const previewCardClasses =
    theme.cardStyle === 'glass'
      ? previewLightText
        ? 'bg-slate-900/70 backdrop-blur-md border-white/20 shadow-lg'
        : 'bg-white/80 backdrop-blur-md border-white/60 shadow-lg'
      : theme.cardStyle === 'minimal'
      ? previewLightText
        ? 'bg-slate-900/35 border-white/15'
        : normalizedBgImg
        ? 'bg-white/90 border-slate-200/70'
        : 'bg-transparent border-slate-300/60'
      : previewLightText
      ? 'bg-slate-900 border-slate-800 shadow-sm'
      : 'bg-white border-slate-200 shadow-sm';

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200';
  const smallInputClass =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Navbar />

      {/* Builder Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-16 z-20 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <OwnerBackButton />
            <h1 className="text-base font-semibold text-slate-900 dark:text-white truncate">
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={performSave}
              disabled={saveStatus === 'saving' || isUploadingImages}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {isUploadingImages ? 'Uploading...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handlePreview}
              disabled={isUploadingImages}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
            {quizMeta.status === 'published' && quizMeta.slug ? (
              <Link
                to={`/quiz/${quizId}/share`}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share & Status
              </Link>
            ) : (
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing || isUploadingImages}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60 whitespace-nowrap"
              >
                {publishing ? (
                  <InlineSpinner className="w-3.5 h-3.5" />
                ) : (
                  <Rocket className="w-3.5 h-3.5" />
                )}
                Publish
              </button>
            )}
          </div>
        </div>

        {/* Builder Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { id: 'details', label: 'Details' },
              { id: 'questions', label: `Questions (${questions.length})` },
              { id: 'formFields', label: 'Form Fields' },
              { id: 'settings', label: 'Settings' },
              { id: 'theme', label: 'Theme' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {saveError && (
          <div
            role="alert"
            className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3"
          >
            {saveError}
          </div>
        )}

        {validationErrors.length > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 space-y-1.5">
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
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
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
                  ownerId={user.uid}
                  quizId={quizId}
                  slotPath="theme/welcome-cover"
                  maxWidth={1600}
                  allowInlineFallback={allowInlineImageFallback}
                  onEnableInlineFallback={() => handleSetInlineFallback(true)}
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
                  htmlFor="quiz-start"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Start Date & Time (optional)
                </label>
                <input
                  id="quiz-start"
                  type="datetime-local"
                  value={startAtStr}
                  onChange={(e) => {
                    setStartAtStr(e.target.value);
                    markDirty();
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="quiz-end"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  End Date & Time (optional)
                </label>
                <input
                  id="quiz-end"
                  type="datetime-local"
                  value={endAtStr}
                  onChange={(e) => {
                    setEndAtStr(e.target.value);
                    markDirty();
                  }}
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
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Add questions and mark correct answers. Answer keys are never exposed to students.
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { type: 'single', label: '+ Single choice' },
                    { type: 'multiple', label: '+ Multiple choice' },
                    { type: 'truefalse', label: '+ True / False' },
                    { type: 'short', label: '+ Short text' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleAddQuestion(item.type)}
                    className="px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No questions yet.
                </p>
                <button
                  type="button"
                  onClick={() => handleAddQuestion('single')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white"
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
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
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
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Points
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          step="0.5"
                          value={q.points}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, { points: Number(e.target.value) || 0 })
                          }
                          className={`${smallInputClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Negative Points
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          step="0.25"
                          value={q.negativePoints}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, {
                              negativePoints: Number(e.target.value) || 0,
                            })
                          }
                          className={`${smallInputClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Time Limit (sec, opt.)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={3600}
                          value={q.timeLimitSeconds}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, {
                              timeLimitSeconds: Number(e.target.value) || 0,
                            })
                          }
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
                        ownerId={user.uid}
                        quizId={quizId}
                        slotPath={`questions/${q.id}`}
                        maxWidth={800}
                        placeholder="Direct link or Google Drive share link"
                        allowInlineFallback={allowInlineImageFallback}
                        onEnableInlineFallback={() => handleSetInlineFallback(true)}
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
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Options (
                            {q.type === 'multiple'
                              ? 'check all correct answers'
                              : 'mark one correct answer'}
                            )
                          </span>
                          {q.type !== 'truefalse' && (
                            <button
                              type="button"
                              onClick={() => handleAddOption(qIdx)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add option
                            </button>
                          )}
                        </div>

                        {q.options.map((opt, optIdx) => (
                          <div key={opt.id} className="flex items-center gap-2.5">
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
                            <input
                              type="text"
                              value={opt.text}
                              disabled={q.type === 'truefalse'}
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
                              className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg disabled:bg-slate-50 dark:disabled:bg-slate-800/40"
                            />
                            {q.type !== 'truefalse' && q.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(qIdx, optIdx)}
                                aria-label="Remove option"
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

        {/* TAB 3: FORM FIELDS */}
        {activeTab === 'formFields' && (
          <section className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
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
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                Add field
              </button>
            </form>
          </section>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="setting-time"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Time Limit (minutes, 0 = no limit)
                </label>
                <input
                  id="setting-time"
                  type="number"
                  min={0}
                  max={1440}
                  value={timeLimitMinutes}
                  onChange={(e) => {
                    setTimeLimitMinutes(Math.max(0, Number(e.target.value) || 0));
                    markDirty();
                  }}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label
                  htmlFor="setting-pass"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Pass Mark Percentage (%)
                </label>
                <input
                  id="setting-pass"
                  type="number"
                  min={0}
                  max={100}
                  value={passPercent}
                  onChange={(e) => {
                    setPassPercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)));
                    markDirty();
                  }}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {(
                [
                  {
                    id: 'attempt-limit',
                    label: 'One attempt per email address',
                    desc: 'Block duplicate submissions from the same student email.',
                    value: attemptLimitPerEmail,
                    setter: setAttemptLimitPerEmail,
                  },
                  {
                    id: 'shuffle-q',
                    label: 'Shuffle question order',
                    desc: 'Randomize question sequence once per student session.',
                    value: shuffleQuestions,
                    setter: setShuffleQuestions,
                  },
                  {
                    id: 'shuffle-opt',
                    label: 'Shuffle answer option order',
                    desc: 'Randomize options within choice questions once per session.',
                    value: shuffleOptions,
                    setter: setShuffleOptions,
                  },
                  {
                    id: 'show-score',
                    label: 'Show score to students immediately',
                    desc: 'If disabled, students see only the thank-you message.',
                    value: showScoreImmediately,
                    setter: setShowScoreImmediately,
                  },
                  {
                    id: 'show-answers',
                    label: 'Show correct answers after submitting',
                    desc: 'Reveal per-question right/wrong review only after grading completes.',
                    value: showAnswersAfterSubmit,
                    setter: setShowAnswersAfterSubmit,
                  },
                  {
                    id: 'tab-switch',
                    label: 'Tab-switch detection',
                    desc: 'Count how many times the student leaves the quiz tab during their attempt.',
                    value: tabSwitchTracking,
                    setter: setTabSwitchTracking,
                  },
                ] as const
              ).map((item) => (
                <div key={item.id} className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <label
                      htmlFor={item.id}
                      className="text-sm font-medium text-slate-900 dark:text-slate-100"
                    >
                      {item.label}
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                  </div>
                  <input
                    id={item.id}
                    type="checkbox"
                    checked={item.value}
                    onChange={(e) => {
                      item.setter(e.target.checked);
                      markDirty();
                    }}
                    className="w-5 h-5 rounded border-slate-300 dark:border-slate-600 shrink-0"
                  />
                </div>
              ))}
              <div className="py-4 flex items-center justify-between gap-4">
                <div>
                  <label
                    htmlFor="inline-image-fallback"
                    className="text-sm font-medium text-slate-900 dark:text-slate-100"
                  >
                    Store uploaded images inside quiz when Firebase Storage is unavailable
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Compresses uploaded images to 300 KB max so device uploads still work without Storage.
                  </p>
                </div>
                <input
                  id="inline-image-fallback"
                  type="checkbox"
                  checked={allowInlineImageFallback}
                  onChange={(e) => handleSetInlineFallback(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 dark:border-slate-600 shrink-0"
                />
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: THEME */}
        {activeTab === 'theme' && (
          <section className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Public Quiz Theme
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize colors, card style, and images shown to students. Google Drive share
                  links convert automatically.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="theme-primary"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Primary Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="theme-primary"
                      type="color"
                      value={theme.primary}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, primary: e.target.value }));
                        markDirty();
                      }}
                      className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800"
                    />
                    <input
                      type="text"
                      value={theme.primary}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, primary: e.target.value }));
                        markDirty();
                      }}
                      className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="theme-bg"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Page Background Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="theme-bg"
                      type="color"
                      value={theme.background}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, background: e.target.value }));
                        markDirty();
                      }}
                      className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800"
                    />
                    <input
                      type="text"
                      value={theme.background}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, background: e.target.value }));
                        markDirty();
                      }}
                      className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="theme-text-color"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Text Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="theme-text-color"
                      type="color"
                      value={theme.textColor || '#0F172A'}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, textColor: e.target.value }));
                        markDirty();
                      }}
                      className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800"
                    />
                    <input
                      type="text"
                      value={theme.textColor || '#0F172A'}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, textColor: e.target.value }));
                        markDirty();
                      }}
                      className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="theme-btn-text-color"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Button Text Color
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
                      className="w-11 h-11 rounded border border-slate-300 dark:border-slate-700 p-1 cursor-pointer bg-white dark:bg-slate-800"
                    />
                    <input
                      type="text"
                      value={theme.buttonTextColor || '#FFFFFF'}
                      onChange={(e) => {
                        setTheme((prev) => ({ ...prev, buttonTextColor: e.target.value }));
                        markDirty();
                      }}
                      className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Card Style
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'glass', label: 'Glass' },
                      { id: 'solid', label: 'Solid' },
                      { id: 'minimal', label: 'Minimal' },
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
                        className={`py-2.5 min-h-[42px] text-xs font-semibold rounded-lg border transition-colors ${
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
                    ownerId={user.uid}
                    quizId={quizId}
                    slotPath="theme/logo"
                    maxWidth={800}
                    allowInlineFallback={allowInlineImageFallback}
                    onEnableInlineFallback={() => handleSetInlineFallback(true)}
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
                    ownerId={user.uid}
                    quizId={quizId}
                    slotPath="theme/banner"
                    maxWidth={1600}
                    allowInlineFallback={allowInlineImageFallback}
                    onEnableInlineFallback={() => handleSetInlineFallback(true)}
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
                    ownerId={user.uid}
                    quizId={quizId}
                    slotPath="theme/background"
                    maxWidth={1600}
                    allowInlineFallback={allowInlineImageFallback}
                    onEnableInlineFallback={() => handleSetInlineFallback(true)}
                    onUploadStateChange={handleUploadStateChange}
                  />

                  <label className="flex items-start gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowInlineImageFallback}
                      onChange={(e) => handleSetInlineFallback(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 mt-0.5 shrink-0"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Store compressed images inside quiz if Firebase Storage is unavailable (max 300 KB each)
                    </span>
                  </label>
                </>
              )}
            </div>

            {/* Live Theme Preview */}
            <div className="lg:col-span-6 space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Live Student View Preview
              </p>
              <div
                className="relative rounded-xl border border-slate-200 dark:border-slate-800 p-6 overflow-hidden transition-colors"
                style={{ backgroundColor: theme.background }}
              >
                {normalizedBgImg && (
                  <>
                    <SafeImage
                      src={normalizedBgImg}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />
                    <div
                      className="absolute inset-0 bg-slate-950/60 pointer-events-none"
                      aria-hidden="true"
                    />
                  </>
                )}

                <div
                  className={`relative z-10 rounded-xl border p-5 space-y-4 transition-colors ${previewCardClasses}`}
                  style={{ color: previewTextColor }}
                >
                  {theme.bannerUrl && isSafeImageSource(theme.bannerUrl) && (
                    <SafeImage
                      src={theme.bannerUrl}
                      alt="Banner preview"
                      className="w-full h-28 object-cover rounded-lg"
                    />
                  )}
                  <div className="flex items-center gap-3">
                    {theme.logoUrl && isSafeImageSource(theme.logoUrl) && (
                      <SafeImage
                        src={theme.logoUrl}
                        alt="Logo preview"
                        className="w-10 h-10 object-contain rounded-lg border border-slate-200 bg-white p-1"
                      />
                    )}
                    <h3 className="font-display text-lg font-bold">{title || 'Untitled Quiz'}</h3>
                  </div>
                  {theme.welcomeCoverUrl && isSafeImageSource(theme.welcomeCoverUrl) && (
                    <SafeImage
                      src={theme.welcomeCoverUrl}
                      alt="Welcome cover preview"
                      className="w-full h-24 object-cover rounded-lg"
                    />
                  )}
                  <p className="text-xs leading-relaxed opacity-80">
                    {welcomeMessage || 'Welcome! Please fill in your details below to begin.'}
                  </p>
                  <button
                    type="button"
                    className="w-full py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-95"
                    style={{ backgroundColor: theme.primary, color: previewBtnText }}
                  >
                    Start Quiz
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
