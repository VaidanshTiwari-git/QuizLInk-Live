import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Moon, Sun, X } from 'lucide-react';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { InlineSpinner } from '../components/Spinner';
import { useTheme } from '../context/ThemeContext';
import { getPublicQuizBySlug } from '../firebase/quizService';
import { isStudentPortalMode } from '../utils/appMode';
import { validateCustomSlug } from '../utils/slug';

const STUDENT_STEPS = [
  {
    title: '01. Enter your code',
    body: 'Type the short code or paste the full quiz link shared by your organizer.',
  },
  {
    title: '02. Add your details',
    body: 'Enter your name and email on the welcome screen — no account needed.',
  },
  {
    title: '03. Complete and submit',
    body: 'Answer each question and submit once finished to record your response.',
  },
] as const;

function extractQuizCode(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/[^/]+\/(?:q\/|join\/)?/i, '')
    .replace(/^\/?(?:q\/|join\/)?/i, '')
    .split(/[?#]/)[0]
    .replace(/\/+$/, '')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .toLowerCase();
}

export const StudentJoinPage: React.FC = () => {
  const navigate = useNavigate();
  const { isDarkSurface, setMode } = useTheme();

  const [codeInput, setCodeInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const homePath = isStudentPortalMode ? '/' : '/join';

  const handleToggleTheme = () => {
    setMode(isDarkSurface ? 'light' : 'dark');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking) return;

    const cleanCode = extractQuizCode(codeInput);
    if (!cleanCode) {
      setError('Please enter the quiz code or link shared by your organizer.');
      return;
    }

    const validation = validateCustomSlug(cleanCode);
    if (!validation.valid) {
      setError(validation.error || 'That quiz code format looks invalid. Check with your organizer.');
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const found = await getPublicQuizBySlug(validation.normalized);
      if (!found) {
        setError(
          `No active quiz was found for "${validation.normalized}". Double-check the spelling and try again.`
        );
        return;
      }
      const targetSlug = found.redirectToSlug || validation.normalized;
      navigate(`/${targetSlug}`);
    } catch {
      // Fallback: let the quiz route resolve directly if offline/transient lookup failed
      navigate(`/${validation.normalized}`);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <PainterlyBackground transitionKey="student-join" />

      {/* Minimal student header: brand + theme switch only (no sign-in) */}
      <header className="sticky top-0 z-30 ql-header transition-colors w-full">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <Link
            to={homePath}
            className="ql-header-brand font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-lg px-1 -mx-1"
          >
            QuizLink
          </Link>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDarkSurface ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            {isDarkSurface ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16 lg:py-20 flex flex-col justify-center ql-page-enter">
        <section className="space-y-8">
          <div className="space-y-3 text-center max-w-xl mx-auto">
            <h1
              className="font-display heading-fluid font-bold tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Enter your quiz code
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
              Type the code or paste the link shared by your organizer to begin right away.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="ql-card p-5 sm:p-8 space-y-4 max-w-2xl mx-auto w-full"
          >
            <label
              htmlFor="student-portal-code-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Quiz code or link
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <input
                  id="student-portal-code-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. ai-901"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'student-code-error' : undefined}
                  className="w-full px-4 py-3.5 pr-10 min-h-[52px] text-base sm:text-lg font-mono bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300/90 dark:border-slate-700 rounded-xl shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:border-blue-600"
                />
                {codeInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setCodeInput('');
                      setError(null);
                    }}
                    aria-label="Clear quiz code"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={checking}
                className="ql-btn-primary w-full sm:w-auto px-6 py-3.5 min-h-[52px] text-base font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {checking ? <InlineSpinner /> : null}
                <span>{checking ? 'Checking...' : 'Start quiz'}</span>
                {!checking && <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>
            </div>

            {error && (
              <div
                id="student-code-error"
                role="alert"
                className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="min-w-0 wrap-anywhere">{error}</span>
              </div>
            )}
          </form>

          <div className="pt-8 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-2xl mx-auto">
            {STUDENT_STEPS.map((item) => (
              <div key={item.title} className="space-y-1.5 min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="ql-footer py-5 px-4 sm:px-6">
        <div className="w-full max-w-5xl mx-auto flex items-center justify-between text-xs">
          <span className="ql-footer-brand font-medium text-slate-700 dark:text-slate-200">
            QuizLink
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            No sign-in required
          </span>
        </div>
      </footer>
    </div>
  );
};
