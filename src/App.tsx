import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OwnerNavigationProvider } from './context/OwnerNavigationContext';
import { ThemeProvider } from './context/ThemeContext';
import { FirebaseProvider } from './firebase/authContext';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PublicQuizPage } from './pages/PublicQuizPage';
import { QuizBuilderPage } from './pages/QuizBuilderPage';
import { ResponseDetailPage } from './pages/ResponseDetailPage';
import { ResponsesPage } from './pages/ResponsesPage';
import { SharePage } from './pages/SharePage';

function LegacyQuizSlugRedirect() {
  const { slug } = useParams<{ slug: string }>();
  if (!slug) {
    return <Navigate to="/404" replace />;
  }
  return <Navigate to={`/${slug}`} replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <FirebaseProvider>
            <BrowserRouter>
              <OwnerNavigationProvider>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/quiz/:quizId/edit" element={<QuizBuilderPage />} />
                <Route path="/quiz/:quizId/share" element={<SharePage />} />
                <Route path="/quiz/:quizId/responses" element={<ResponsesPage />} />
                <Route path="/quiz/:quizId/responses/:responseId" element={<ResponseDetailPage />} />
                <Route path="/q/:slug" element={<LegacyQuizSlugRedirect />} />
                <Route path="/preview/:quizId" element={<PublicQuizPage isPreviewRoute />} />
                <Route path="/404" element={<NotFoundPage />} />
                <Route path="/:slug" element={<PublicQuizPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </OwnerNavigationProvider>
          </BrowserRouter>
        </FirebaseProvider>
      </ThemeProvider>
    </MotionConfig>
    </ErrorBoundary>
  );
}
