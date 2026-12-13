import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { isStudentPortalMode } from '../utils/appMode';

export const NotFoundPage: React.FC<{
  title?: string;
  message?: string;
}> = ({
  title = 'Quiz link not available',
  message = 'The link you followed may be incorrect, unpublished, or no longer active.',
}) => {
  return (
    <div className="min-h-screen relative flex flex-col transition-colors">
      <PainterlyBackground transitionKey="not-found" />
      <Navbar hideAuth={isStudentPortalMode} />
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:p-6 ql-page-enter">
        <div className="w-full sm:max-w-md ql-card p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
            <FileQuestion className="w-6 h-6" />
          </div>
          <h1 className="font-display heading-fluid font-bold text-slate-900 dark:text-white wrap-anywhere">{title}</h1>
          <p className="text-base sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed wrap-anywhere">{message}</p>
          <div className="pt-2">
            <Link
              to="/"
              className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] text-sm font-semibold"
            >
              {isStudentPortalMode ? 'Enter a quiz code' : 'Back to QuizLink'}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};
