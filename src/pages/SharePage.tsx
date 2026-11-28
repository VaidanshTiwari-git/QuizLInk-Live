import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Link2,
  PauseCircle,
  PlayCircle,
  Rocket,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { OwnerBackButton } from '../components/OwnerBackButton';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useAuth } from '../firebase/authContext';
import {
  claimQuizSlugTransaction,
  generateUniqueSlugFromTitle,
  getQuizById,
  isSlugAvailableForQuiz,
  publishQuiz,
  updateQuizStatus,
} from '../firebase/quizService';
import { QuizDoc, QuizStatus } from '../types/quiz';
import { sanitizeSlugInput, validateCustomSlug } from '../utils/slug';

export const SharePage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState<QuizDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Custom link editor state
  const [editingSlug, setEditingSlug] = useState(false);
  const [slugInput, setSlugInput] = useState('');
  const [slugCheckState, setSlugCheckState] = useState<
    'idle' | 'checking' | 'available' | 'unavailable' | 'invalid'
  >('idle');
  const [slugCheckMessage, setSlugCheckMessage] = useState('');
  const [savingSlug, setSavingSlug] = useState(false);
  const [slugSavedNotice, setSlugSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    if (!quizId) return;

    (async () => {
      try {
        const doc = await getQuizById(quizId);
        if (!doc || doc.ownerId !== user.uid) {
          setError('Quiz not found or access denied.');
          setLoading(false);
          return;
        }
        setQuiz(doc);
        setSlugInput(doc.slug || '');
        setEditingSlug(doc.status === 'draft');
        setLoading(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load quiz.');
        setLoading(false);
      }
    })();
  }, [quizId, user, authLoading, navigate]);

  const publicUrl = quiz?.slug ? `${window.location.origin}/q/${quiz.slug}` : '';
  const draftPreviewSlug = sanitizeSlugInput(slugInput) || slugInput.trim().toLowerCase();
  const draftPreviewUrl = draftPreviewSlug
    ? `${window.location.origin}/q/${draftPreviewSlug}`
    : `${window.location.origin}/q/...`;

  // Real-time availability check while typing custom slug
  useEffect(() => {
    if (!quiz || !editingSlug) return;
    const raw = slugInput.trim().toLowerCase();
    if (!raw) {
      setSlugCheckState('invalid');
      setSlugCheckMessage('Enter a quiz link name (2–60 lowercase letters, numbers, hyphens).');
      return;
    }

    const validation = validateCustomSlug(raw);
    if (!validation.valid) {
      setSlugCheckState('invalid');
      setSlugCheckMessage(validation.error || 'Invalid quiz link.');
      return;
    }

    if (validation.normalized === quiz.slug) {
      setSlugCheckState('available');
      setSlugCheckMessage('Current link for this quiz.');
      return;
    }

    let cancelled = false;
    setSlugCheckState('checking');
    setSlugCheckMessage('Checking availability...');

    const timer = setTimeout(async () => {
      try {
        const res = await isSlugAvailableForQuiz(validation.normalized, quiz.id);
        if (cancelled) return;
        if (res.available) {
          setSlugCheckState('available');
          setSlugCheckMessage('Link is available!');
        } else {
          setSlugCheckState('unavailable');
          setSlugCheckMessage(res.reason || 'That link is already taken.');
        }
      } catch {
        if (!cancelled) {
          setSlugCheckState('idle');
          setSlugCheckMessage('');
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slugInput, quiz, editingSlug]);

  useEffect(() => {
    if (!publicUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(publicUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [publicUrl]);

  const handleSaveSlug = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!quiz || !user || savingSlug) return;

    const validation = validateCustomSlug(slugInput);
    if (!validation.valid) {
      setSlugCheckState('invalid');
      setSlugCheckMessage(validation.error || 'Invalid quiz link.');
      return;
    }

    setSavingSlug(true);
    setError(null);
    setSlugSavedNotice(null);
    try {
      const previousSlug = quiz.slug;
      const savedSlug = await claimQuizSlugTransaction({
        quizId: quiz.id,
        ownerId: user.uid,
        newSlug: validation.normalized,
        markCustomized: true,
      });
      setQuiz({ ...quiz, slug: savedSlug, slugCustomized: true });
      setSlugInput(savedSlug);
      if (quiz.status !== 'draft') {
        setEditingSlug(false);
        if (previousSlug && previousSlug !== savedSlug) {
          setSlugSavedNotice(
            `Updated link to /q/${savedSlug}. Earlier links (/q/${previousSlug}) now redirect automatically.`
          );
        } else {
          setSlugSavedNotice(`Saved custom link /q/${savedSlug}.`);
        }
      } else {
        setSlugSavedNotice(`Custom link /q/${savedSlug} reserved for this quiz.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save custom quiz link.');
    } finally {
      setSavingSlug(false);
    }
  };

  const handleSuggestFromTitle = async () => {
    if (!quiz) return;
    setSlugSavedNotice(null);
    const suggested = await generateUniqueSlugFromTitle(quiz.title, quiz.id);
    setSlugInput(suggested);
  };

  const handlePublish = async () => {
    if (!quiz || !user || busy) return;
    setBusy(true);
    setError(null);
    setSlugSavedNotice(null);
    try {
      // Save custom slug first if owner edited it in draft state
      let activeSlug = quiz.slug;
      let customized = Boolean(quiz.slugCustomized);
      const trimmedDraft = slugInput.trim().toLowerCase();
      if (trimmedDraft && trimmedDraft !== quiz.slug) {
        const validation = validateCustomSlug(trimmedDraft);
        if (!validation.valid) {
          setError(validation.error || 'Please fix the custom quiz link before publishing.');
          setBusy(false);
          return;
        }
        activeSlug = await claimQuizSlugTransaction({
          quizId: quiz.id,
          ownerId: user.uid,
          newSlug: validation.normalized,
          markCustomized: true,
          preserveRedirect: false,
        });
        customized = true;
      }

      const slug = await publishQuiz(quiz.id, user.uid, activeSlug);
      setQuiz({ ...quiz, status: 'published', slug, slugCustomized: customized });
      setSlugInput(slug);
      setEditingSlug(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish quiz.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetStatus = async (status: QuizStatus) => {
    if (!quiz || busy) return;
    setBusy(true);
    setError(null);
    try {
      await updateQuizStatus(quiz.id, status);
      setQuiz({ ...quiz, status });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update quiz status.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !quiz) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `quizlink-${quiz.slug || quiz.id}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground />
        <Navbar />
        <FullPageSpinner label="Loading share settings..." />
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground />
        <Navbar />
        <div className="max-w-lg mx-auto p-6 mt-12 bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl text-center space-y-4">
          <p className="text-sm text-red-700 dark:text-red-400">{error || 'Quiz not found'}</p>
          <div className="flex justify-center">
            <OwnerBackButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 transition-colors">
      <PainterlyBackground />
      <Navbar />

      <main className="w-full max-w-full lg:max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <OwnerBackButton />
            <h1 className="font-display heading-fluid font-bold text-slate-900 dark:text-white wrap-anywhere">
              {quiz.title}
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <Link
              to={`/quiz/${quiz.id}/edit`}
              className="w-full sm:w-auto px-3.5 py-2 min-h-[40px] inline-flex items-center justify-center text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Edit Quiz
            </Link>
            <Link
              to={`/quiz/${quiz.id}/responses`}
              className="w-full sm:w-auto px-3.5 py-2 min-h-[40px] inline-flex items-center justify-center text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              View Responses
            </Link>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3 flex items-start gap-2 wrap-anywhere"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="min-w-0 wrap-anywhere">{error}</span>
          </div>
        )}

        {slugSavedNotice && (
          <div
            role="status"
            className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-3 flex items-start gap-2 wrap-anywhere"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="min-w-0 wrap-anywhere">{slugSavedNotice}</span>
          </div>
        )}

        {/* Status Card */}
        <section className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Current Quiz Status
              </p>
              <div className="flex items-center gap-2">
                {quiz.status === 'published' && (
                  <span className="inline-flex items-center gap-1.5 text-base font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    Published — Accepting responses
                  </span>
                )}
                {quiz.status === 'paused' && (
                  <span className="inline-flex items-center gap-1.5 text-base font-semibold text-amber-700 dark:text-amber-400">
                    <PauseCircle className="w-5 h-5 shrink-0" />
                    Paused — Temporarily unavailable to students
                  </span>
                )}
                {quiz.status === 'closed' && (
                  <span className="inline-flex items-center gap-1.5 text-base font-semibold text-red-700 dark:text-red-400">
                    <XCircle className="w-5 h-5 shrink-0" />
                    Closed — Submissions ended
                  </span>
                )}
                {quiz.status === 'draft' && (
                  <span className="inline-flex items-center gap-1.5 text-base font-semibold text-slate-700 dark:text-slate-300">
                    Draft — Not yet published
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
              {quiz.status === 'draft' && (
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={busy}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60"
                >
                  {busy ? <InlineSpinner /> : <Rocket className="w-4 h-4" />}
                  Publish Quiz
                </button>
              )}
              {quiz.status === 'published' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSetStatus('paused')}
                    disabled={busy}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-950/70"
                  >
                    <PauseCircle className="w-4 h-4" />
                    Pause
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetStatus('closed')}
                    disabled={busy}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/70"
                  >
                    <XCircle className="w-4 h-4" />
                    Close
                  </button>
                </>
              )}
              {(quiz.status === 'paused' || quiz.status === 'closed') && (
                <button
                  type="button"
                  onClick={() => handleSetStatus('published')}
                  disabled={busy}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <PlayCircle className="w-4 h-4" />
                  Resume / Reopen
                </button>
              )}
            </div>
          </div>

          {/* Custom Quiz Link Editor (Available before publishing AND via "Change link" after publishing) */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {quiz.status === 'draft' ? 'Customize Quiz Link Before Publishing' : 'Custom Quiz Link'}
                </h2>
              </div>
              {quiz.status !== 'draft' && !editingSlug && (
                <button
                  type="button"
                  onClick={() => {
                    setSlugInput(quiz.slug || '');
                    setSlugSavedNotice(null);
                    setEditingSlug(true);
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Change link
                </button>
              )}
            </div>

            {editingSlug && (
              <form
                onSubmit={handleSaveSlug}
                className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex-1 flex items-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-slate-900 dark:focus-within:ring-slate-200 min-w-0">
                    <span className="px-3 py-2.5 text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 whitespace-nowrap select-none">
                      /q/
                    </span>
                    <input
                      type="text"
                      value={slugInput}
                      onChange={(e) => {
                        setSlugSavedNotice(null);
                        setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'));
                      }}
                      maxLength={60}
                      placeholder="microsoft-quiz-2026"
                      aria-label="Custom quiz link slug"
                      className="flex-1 min-w-0 px-3 py-2.5 min-h-[42px] text-sm font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSuggestFromTitle}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Use title
                    </button>
                    <button
                      type="submit"
                      disabled={
                        savingSlug ||
                        slugCheckState === 'checking' ||
                        slugCheckState === 'invalid' ||
                        slugCheckState === 'unavailable'
                      }
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingSlug ? <InlineSpinner className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                      Save link
                    </button>
                    {quiz.status !== 'draft' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSlugInput(quiz.slug || '');
                          setEditingSlug(false);
                        }}
                        className="w-full sm:w-auto px-3 py-2.5 min-h-[42px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <p className="font-mono text-slate-600 dark:text-slate-300 wrap-anywhere">
                    Preview: <span className="font-semibold">{draftPreviewUrl}</span>
                  </p>
                  {slugCheckMessage && (
                    <span
                      className={`font-medium wrap-anywhere ${
                        slugCheckState === 'available'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : slugCheckState === 'checking'
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {slugCheckMessage}
                    </span>
                  )}
                </div>

                {quiz.status !== 'draft' && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Old published links automatically redirect students to your new link.
                  </p>
                )}
              </form>
            )}
          </div>

          {quiz.slug && (
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 space-y-4 min-w-0">
                <div>
                  <label
                    htmlFor="public-share-url"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Public Student Link
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      id="public-share-url"
                      type="text"
                      readOnly
                      value={publicUrl}
                      className="w-full sm:flex-1 px-3.5 py-2.5 min-h-[44px] text-sm font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg min-w-0"
                    />
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap shrink-0"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to={`/q/${quiz.slug}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white underline underline-offset-4"
                  >
                    Open student page
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 wrap-anywhere">
                    Code: {quiz.slug}
                  </span>
                </div>
              </div>

              <div className="md:col-span-5 flex flex-col items-center gap-3 p-5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${quiz.title}`}
                    className="w-44 max-w-full h-auto rounded-lg bg-white p-2 border border-slate-200"
                  />
                )}
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={!qrDataUrl}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download QR Code (PNG)
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
