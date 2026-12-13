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
import { StudentJoinPage } from './pages/StudentJoinPage';
import { isStudentPortalMode } from './utils/appMode';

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
                <Route path="/" element={isStudentPortalMode ? <StudentJoinPage /> : <LandingPage />} />
                <Route path="/join" element={<StudentJoinPage />} />
                <Route
                  path="/dashboard"
                  element={isStudentPortalMode ? <Navigate to="/" replace /> : <DashboardPage />}
                />
                <Route
                  path="/quiz/:quizId/edit"
                  element={isStudentPortalMode ? <Navigate to="/" replace /> : <QuizBuilderPage />}
                />
                <Route
                  path="/quiz/:quizId/share"
                  element={isStudentPortalMode ? <Navigate to="/" replace /> : <SharePage />}
                />
                <Route
                  path="/quiz/:quizId/responses"
                  element={isStudentPortalMode ? <Navigate to="/" replace /> : <ResponsesPage />}
                />
                <Route
                  path="/quiz/:quizId/responses/:responseId"
                  element={isStudentPortalMode ? <Navigate to="/" replace /> : <ResponseDetailPage />}
                />
                <Route path="/q/:slug" element={<LegacyQuizSlugRedirect />} />
                <Route
                  path="/preview/:quizId"
                  element={
                    isStudentPortalMode ? <Navigate to="/" replace /> : <PublicQuizPage isPreviewRoute />
                  }
                />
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
