import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  LayoutDashboard,
  MessageSquare,
  Palette,
  Sparkles,
  Users,
} from 'lucide-react';
import heroStudioImg from '../assets/images/hero_quizlink_studio_1795797696291.jpg';
import { Navbar } from '../components/Navbar';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { InlineSpinner } from '../components/Spinner';
import { useAuth } from '../firebase/authContext';

const HOW_IT_WORKS_STEPS = [
  {
    step: '1. Create',
    body: 'Build your questions, set respondent fields, and tailor the rules and theme in one workspace.',
  },
  {
    step: '2. Share',
    body: 'Publish a short custom link and QR code that students open straight away without an account.',
  },
  {
    step: '3. See results',
    body: 'Grade submissions automatically, review feedback, and export scores to CSV or Excel.',
  },
] as const;

const FEATURE_CARDS = [
  {
    icon: Palette,
    title: 'Custom themes',
    body: 'Adjust colors, typography, card styles, banners, logos, and background artwork for every quiz.',
  },
  {
    icon: BookOpen,
    title: 'Rules and consent',
    body: 'Display your quiz rules in a scrollable reader before students tick consent and start.',
  },
  {
    icon: Sparkles,
    title: 'Two truths and one lie',
    body: 'Run spot-the-lie rounds alongside single choice, multiple choice, true/false, and short text.',
  },
  {
    icon: MessageSquare,
    title: 'Feedback form',
    body: 'Collect star ratings, quick yes/no replies, and written feedback right after submission.',
  },
  {
    icon: Users,
    title: 'Organiser contact cards',
    body: 'Share organiser profiles, LinkedIn, email, phone, and an optional WhatsApp group at the end.',
  },
  {
    icon: BarChart3,
    title: 'Results export',
    body: 'Filter live responses, inspect question accuracy charts, and download CSV or Excel reports.',
  },
] as const;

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
    const clean = slugInput
      .trim()
      .replace(/^https?:\/\/[^/]+\/(?:q\/)?/i, '')
      .replace(/^\/?(?:q\/)?/i, '')
      .replace(/[^a-zA-Z0-9-]/g, '')
      .toLowerCase();
    if (clean) {
      navigate(`/${clean}`);
    }
  };

  const handleBackToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div id="top" className="min-h-screen relative text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <PainterlyBackground transitionKey="landing" />
      <Navbar />

      <main className="flex-1 w-full ql-page-enter">
        {/* Hero */}
        <section className="border-b border-slate-200/70 dark:border-slate-800/70 bg-white/65 dark:bg-slate-900/65 backdrop-blur-md">
          <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5 min-w-0">
              <h1
                className="font-display heading-fluid font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Create custom quizzes, share one link, and see every result clearly.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Build branded quizzes for classes and events while students join in seconds without an account.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 wrap-anywhere"
                >
                  {authError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                {user ? (
                  <Link
                    to="/dashboard"
                    className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    My dashboard
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] text-sm font-semibold whitespace-nowrap shrink-0"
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
                    Sign in as organiser
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>

              <form
                onSubmit={handleOpenQuizCode}
                className="pt-4 border-t border-slate-200/70 dark:border-slate-800 w-full sm:max-w-md"
              >
                <label
                  htmlFor="student-code-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2"
                >
                  Join a quiz
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    id="student-code-input"
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="Enter quiz code or link"
                    className="w-full sm:flex-1 px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-white/95 dark:bg-slate-950/85 text-slate-900 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700/90 rounded-xl shadow-xs transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600 focus:bg-white dark:focus:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="ql-btn-secondary w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white/95 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/90 hover:bg-white dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    Join a quiz
                  </button>
                </div>
              </form>
            </div>

            <div className="lg:col-span-6 min-w-0">
              <div className="w-full aspect-[16/10] rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shadow-sm flex items-center justify-center">
                {!imgError ? (
                  <img
                    src={heroStudioImg}
                    alt="QuizLink organizer workspace alongside a mobile student quiz screen"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover object-center block"
                  />
                ) : (
                  <div className="p-10 text-center space-y-2 text-slate-500 dark:text-slate-400">
                    <BarChart3 className="w-10 h-10 mx-auto text-slate-400" />
                    <p className="text-sm font-medium">QuizLink</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="workflow"
          className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8"
        >
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display subheading-fluid font-bold text-slate-900 dark:text-white">
              How it works
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300">
              Go from draft to live results in three simple steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div key={item.step} className="ql-card p-5 sm:p-6 space-y-2 min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {item.step}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature Grid */}
        <section
          id="features"
          className="border-t border-slate-200/70 dark:border-slate-800/70 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md"
        >
          <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display subheading-fluid font-bold text-slate-900 dark:text-white">
                Built for classrooms, clubs, and live events
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                Every setting stays clear for organisers and straightforward for students.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {FEATURE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.title} className="ql-card p-5 sm:p-6 space-y-3 min-w-0">
                    <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <h3 className="font-semibold text-slate-900 dark:text-white">
                      {card.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {card.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 dark:border-slate-800/70 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md py-6 px-4 sm:px-6">
        <div className="w-full max-w-full lg:max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">QuizLink</span>
          <button
            type="button"
            onClick={handleBackToTop}
            className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Back to top
          </button>
        </div>
      </footer>
    </div>
  );
};
