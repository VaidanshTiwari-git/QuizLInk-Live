import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { PainterlyBackground } from '../components/PainterlyBackground';

export const NotFoundPage: React.FC<{
  title?: string;
  message?: string;
}> = ({
  title = 'Quiz link not available',
  message = 'The link you followed may be incorrect, unpublished, or no longer active.',
}) => {
  return (
    <div className="min-h-screen relative flex flex-col transition-colors">
      <PainterlyBackground />
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:p-6">
        <div className="w-full sm:max-w-md bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-white/70 dark:border-slate-800/80 shadow-sm rounded-xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
            <FileQuestion className="w-6 h-6" />
          </div>
          <h1 className="font-display heading-fluid font-bold text-slate-900 dark:text-white wrap-anywhere">{title}</h1>
          <p className="text-base sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed wrap-anywhere">{message}</p>
          <div className="pt-2">
            <Link
              to="/"
              className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors"
            >
              Back to QuizLink
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};
