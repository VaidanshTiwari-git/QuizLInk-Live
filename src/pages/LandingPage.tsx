import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, CheckCircle2, LayoutDashboard, Lock, QrCode, ShieldCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { InlineSpinner } from '../components/Spinner';
import { useAuth } from '../firebase/authContext';

export const LandingPage: React.FC = () => {
  const { user, signInWithGoogle, authError } = useAuth();
  const navigate = useNavigate();
  const [signingIn, setSigningIn] = useState(false);
  const [slugInput, setSlugInput] = useState('');
  const [imgError, setImgError] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    const signedIn = await signInWithGoogle();
    setSigningIn(false);
    if (signedIn) {
      navigate('/dashboard');
    }
  };

  const handleOpenQuizCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = slugInput.trim().replace(/^.*\/q\//, '').replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
    if (clean) {
      navigate(`/q/${clean}`);
    }
  };

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <PainterlyBackground />
      <Navbar />

      <main className="flex-1 w-full">
        {/* Hero Split */}
        <section className="border-b border-slate-200/70 dark:border-slate-800/70 bg-white/65 dark:bg-slate-900/65 backdrop-blur-md">
          <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5 sm:space-y-6 min-w-0">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                For educators, event hosts, and training organizers
              </p>
              <h1
                className="font-display heading-fluid font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Create custom quizzes, share one link, and grade securely.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl wrap-anywhere">
                QuizLink lets you build branded assessments with custom student registration fields,
                automatic server-side grading, QR code sharing, and live response analytics. Students
                never need an account.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 wrap-anywhere"
                >
                  {authError}
                </div>
              )}

              {user ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                  <Link
                    to="/dashboard"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    My Dashboard
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] text-sm font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {signingIn ? (
                      <InlineSpinner />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                        />
                      </svg>
                    )}
                    Sign in with Google
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleOpenQuizCode}
                className="pt-4 border-t border-slate-100 dark:border-slate-800 w-full sm:max-w-md"
              >
                <label
                  htmlFor="student-code-input"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2"
                >
                  Joining as a student? Enter a quiz code or link
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    id="student-code-input"
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="e.g. a7k9m2"
                    className="w-full sm:flex-1 px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-white/85 dark:bg-slate-950/80 text-slate-900 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700/90 rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200 focus:bg-white dark:focus:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white/85 dark:bg-slate-800/85 border border-slate-200/90 dark:border-slate-700/90 rounded-lg shadow-xs hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Open Quiz
                  </button>
                </div>
              </form>
            </div>

            <div className="lg:col-span-6 flex min-w-0">
              <div className="w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 min-h-[220px] sm:min-h-[280px] lg:min-h-[420px] flex items-center justify-center">
                {!imgError ? (
                  <img
                    src="/src/assets/images/hero_quizlink_studio_1795797696291.jpg"
                    alt="QuizLink organizer analytics workspace alongside a student mobile quiz screen"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-auto max-w-full lg:h-full object-cover"
                  />
                ) : (
                  <div className="p-10 text-center space-y-2 text-slate-500 dark:text-slate-400">
                    <BarChart3 className="w-10 h-10 mx-auto text-slate-400" />
                    <p className="text-sm font-medium">QuizLink Assessment Studio</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section id="workflow" className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8 sm:space-y-10">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display subheading-fluid font-bold text-slate-900 dark:text-white">
              01. Built for real classroom and event workflows
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300">
              Configure every detail before you publish, share anywhere on mobile or projector screens,
              and track incoming submissions in real time.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            <div className="bg-white/80 dark:bg-slate-900/75 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl p-5 sm:p-6 space-y-3 min-w-0">
              <QrCode className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              <h3 className="font-semibold text-slate-900 dark:text-white">Short links & QR codes</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Publishing generates a unique 6-character link and a downloadable PNG QR code. Pause or
                close access at any moment.
              </p>
            </div>

            <div
              id="grading"
              className="bg-white/80 dark:bg-slate-900/75 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl p-5 sm:p-6 space-y-3 min-w-0"
            >
              <Lock className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              <h3 className="font-semibold text-slate-900 dark:text-white">Owner-only answer keys</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Answer keys are stored in an owner-only subcollection and graded inside your
                organizer workspace. Correct answers stay hidden from students.
              </p>
            </div>

            <div
              id="analytics"
              className="bg-white/80 dark:bg-slate-900/75 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl p-5 sm:p-6 space-y-3 min-w-0"
            >
              <BarChart3 className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              <h3 className="font-semibold text-slate-900 dark:text-white">Live charts & CSV / Excel</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Inspect score bands, per-question accuracy, and submission velocity live, then export
                filtered tables to CSV or Excel (.xlsx).
              </p>
            </div>
          </div>
        </section>

        {/* Privacy & Integrity */}
        <section id="privacy" className="border-t border-slate-200/70 dark:border-slate-800/70 bg-white/65 dark:bg-slate-900/65 backdrop-blur-md">
          <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14 grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            <div className="space-y-3 min-w-0">
              <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Respondent Privacy & Integrity</span>
              </div>
              <h2 className="font-display subheading-fluid font-bold text-slate-900 dark:text-white">
                Transparent consent and organizer control
              </h2>
              <p className="text-base sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                Students review a clear privacy notice and confirm consent before starting. Organizers
                can enforce one attempt per email, optional access codes, tab-switch counts, and delete
                individual responses or entire quizzes with audit logging.
              </p>
            </div>
            <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 min-w-0">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Custom respondent forms with required validation on client and server</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Single choice, multiple choice, true/false, and short-text questions</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Duplicate-submission protection via session tokens and server transactions</span>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 dark:border-slate-800/70 bg-white/55 dark:bg-slate-900/55 backdrop-blur-md py-6 px-4 sm:px-6">
        <div className="w-full max-w-full lg:max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left text-xs text-slate-500 dark:text-slate-400">
          <span>QuizLink — Assessment Builder & Automated Grading</span>
          <span>Powered by Firebase Authentication &amp; Cloud Firestore</span>
        </div>
      </footer>
    </div>
  );
};
