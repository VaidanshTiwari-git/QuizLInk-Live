import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Award, Check, CheckCircle2, Copy, Download, Printer, Trash2, XCircle } from 'lucide-react';
import { CertificatePreview } from '../components/CertificatePreview';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { Navbar } from '../components/Navbar';
import { OwnerBackButton } from '../components/OwnerBackButton';
import { PainterlyBackground } from '../components/PainterlyBackground';
import { FullPageSpinner, InlineSpinner } from '../components/Spinner';
import { useOwnerNavigation } from '../context/OwnerNavigationContext';
import { useAuth } from '../firebase/authContext';
import {
  deleteSingleResponse,
  getResponseDetail,
  gradePendingResponsesForQuiz,
} from '../firebase/quizService';
import {
  AnswerKeyDoc,
  FormFieldDoc,
  QuestionDoc,
  QuizDoc,
  QuizResponseDoc,
  ResponseAnswerDoc,
} from '../types/quiz';
import {
  CertificateData,
  downloadCertificatePdf,
  extractStudentCertificateName,
  formatCertificateDate,
  generateCertificateId,
  resolveResponseCertificatePlan,
} from '../utils/certificate';
import { formatDateTime, formatDuration } from '../utils/format';

export const ResponseDetailPage: React.FC = () => {
  const { quizId, responseId } = useParams<{ quizId: string; responseId: string }>();
  const { user, loading: authLoading } = useAuth();
  const { goBack } = useOwnerNavigation();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [copiedCertId, setCopiedCertId] = useState(false);
  const [downloadingCertPdf, setDownloadingCertPdf] = useState(false);
  const [certNotice, setCertNotice] = useState<string | null>(null);

  const [data, setData] = useState<{
    quiz: QuizDoc;
    response: QuizResponseDoc;
    answers: Record<string, ResponseAnswerDoc>;
    questions: QuestionDoc[];
    answerKeys: Record<string, AnswerKeyDoc>;
    formFields: FormFieldDoc[];
  } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    if (!quizId || !responseId) return;

    (async () => {
      try {
        let res = await getResponseDetail(quizId, responseId);
        if (!res || res.quiz.ownerId !== user.uid) {
          setError('Response not found or access denied.');
          setLoading(false);
          return;
        }
        if (res.response.graded === false) {
          const didGrade = await gradePendingResponsesForQuiz(quizId);
          if (didGrade) {
            const refreshed = await getResponseDetail(quizId, responseId);
            if (refreshed) res = refreshed;
          }
        }
        setData(res);
        setLoading(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load response detail.');
        setLoading(false);
      }
    })();
  }, [quizId, responseId, user, authLoading, navigate]);

  const handleDelete = async () => {
    if (!data || !user) return;
    await deleteSingleResponse(data.quiz, data.response.id, user.uid);
    goBack();
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`response-detail-${quizId || 'q'}-${responseId || 'r'}`} />
        <Navbar />
        <FullPageSpinner label="Loading response..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen relative">
        <PainterlyBackground transitionKey={`response-detail-${quizId || 'q'}-${responseId || 'r'}`} />
        <Navbar />
        <div className="max-w-lg mx-auto p-6 mt-12 ql-card text-center space-y-4">
          <p className="text-sm text-red-700 dark:text-red-400">{error || 'Response not found'}</p>
          <div className="flex justify-center">
            <OwnerBackButton />
          </div>
        </div>
      </div>
    );
  }

  const { quiz, response, answers, questions, answerKeys, formFields } = data;
  const activeFields = formFields.filter((f) => f.enabled);
  const certificateId = generateCertificateId(quiz.id, response.id);
  const plan = resolveResponseCertificatePlan(
    quiz,
    {
      score: response.score,
      totalPoints: response.totalPoints,
      percentage: response.percentage,
      passed: Boolean(response.passed),
      rank: response.rank || 1,
      respondentDetails: response.respondentDetails,
      email: response.email,
      certificateTypeId: response.certificateTypeId,
      pendingGrading: response.graded === false,
    },
    formFields
  );
  const certEligible = plan.eligible;
  const certDesign = plan.design;
  const effectiveTemplateUrl = plan.templateUrl;
  const certNamePos = plan.namePos;
  const certElements = plan.elements;
  const certData: CertificateData = {
    studentName: extractStudentCertificateName(
      response.respondentDetails,
      response.email,
      formFields
    ),
    quizTitle: quiz.title,
    scoreText: `${response.score} / ${response.totalPoints}`,
    percentText: `${response.percentage}%`,
    rankText: `#${response.rank || 1}`,
    dateText: formatCertificateDate(response.submittedAt),
    certificateId,
    organiserName: certDesign.organiserName,
  };

  return (
    <div className="min-h-screen relative text-slate-900 dark:text-slate-100 transition-colors print:bg-white print:text-slate-900">
      <PainterlyBackground transitionKey={`response-detail-${quizId || 'q'}-${responseId || 'r'}`} />
      <Navbar />

      <main className="w-full max-w-full lg:max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 print-container ql-page-enter">
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <OwnerBackButton />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/80 hover:bg-white dark:hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Summary
            </button>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="ql-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-red-700 dark:text-red-400 bg-white/90 dark:bg-slate-900/90 border border-red-200/80 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Response
            </button>
          </div>
        </div>

        {/* Summary Header */}
        <section className="ql-card p-4 sm:p-6 space-y-6 print:bg-white print:border-slate-300 print:shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 wrap-anywhere">{quiz.title}</p>
              <h1 className="font-display heading-fluid font-bold text-slate-900 dark:text-white mt-0.5 print:text-slate-900 wrap-anywhere">
                {response.respondentDetails?.full_name || response.email}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Submitted {formatDateTime(response.submittedAt)} · Attempt #{response.attemptNumber}
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-6">
              <div className="sm:text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Score</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white print:text-slate-900">
                  {response.score} / {response.totalPoints}
                </p>
                <p className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-400">
                  {response.percentage}% · Rank #{response.rank}
                </p>
              </div>
              <div>
                {response.passed ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" />
                    Passed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-400">
                    <XCircle className="w-5 h-5" />
                    Failed
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Respondent Details & Telemetry */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Respondent Details
              </h2>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {activeFields.map((f) => (
                  <div key={f.id} className="py-2 flex justify-between gap-4 min-w-0">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">{f.label}</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100 text-right print:text-slate-900 min-w-0 wrap-anywhere">
                      {response.respondentDetails?.[f.key] || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Session Details
              </h2>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Time Taken</dt>
                  <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {formatDuration(response.durationSeconds)}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Tab Switches</dt>
                  <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {response.tabSwitchCount}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Browser</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {response.deviceInfo.browser}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Operating System</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {response.deviceInfo.os}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-4 items-center">
                  <dt className="text-slate-500 dark:text-slate-400">Certificate ID</dt>
                  <dd className="flex items-center gap-2 font-mono font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    <span>{certificateId}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(certificateId);
                        setCopiedCertId(true);
                        setTimeout(() => setCopiedCertId(false), 1800);
                      }}
                      aria-label="Copy certificate ID"
                      className="no-print p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                    >
                      {copiedCertId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* Certificate Verification */}
        {quiz.certificateEnabled && (
          <section className="no-print ql-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Award className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Certificate Verification
                  </h2>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      certEligible
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {certEligible ? plan.typeName || 'Eligible' : 'Not Eligible'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ID:{' '}
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {certificateId}
                  </span>{' '}
                  · Rule: {plan.ruleSummary}
                </p>
              </div>

              {certEligible && (
                <button
                  type="button"
                  disabled={downloadingCertPdf}
                  onClick={async () => {
                    setDownloadingCertPdf(true);
                    setCertNotice(null);
                    try {
                      const res = await downloadCertificatePdf(
                        certDesign,
                        certData,
                        `${quiz.title}-${certData.studentName}-certificate`,
                        {
                          templateUrl: effectiveTemplateUrl,
                          namePos: certNamePos,
                          elements: certElements,
                        }
                      );
                      if (res.skippedExternalImages.length > 0) {
                        setCertNotice(
                          `Note: ${res.skippedExternalImages.join(', ')} could not be embedded in the PDF due to external site CORS restrictions.`
                        );
                      }
                    } catch (err) {
                      setCertNotice(
                        err instanceof Error ? err.message : 'Unable to generate PDF.'
                      );
                    } finally {
                      setDownloadingCertPdf(false);
                    }
                  }}
                  className="ql-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold shrink-0 disabled:opacity-60"
                >
                  {downloadingCertPdf ? (
                    <InlineSpinner className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {downloadingCertPdf ? 'Generating PDF...' : 'Download PDF'}
                </button>
              )}
            </div>

            {certEligible ? (
              <CertificatePreview
                design={certDesign}
                data={certData}
                templateUrl={effectiveTemplateUrl}
                namePos={certNamePos}
                elements={certElements}
                allowExpand
              />
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This respondent did not qualify under the current certificate rules (
                {plan.ruleSummary}).
              </p>
            )}

            {certNotice && (
              <p
                role="status"
                className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2"
              >
                {certNotice}
              </p>
            )}
          </section>
        )}

        {/* Question-by-Question Review */}
        <section className="ql-card p-4 sm:p-6 space-y-5 print:bg-white print:border-slate-300 print:shadow-none">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white print:text-slate-900">
            Question-by-Question Review
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {questions.map((q, idx) => {
              const ans = answers[q.id];
              const ak = answerKeys[q.id];
              const optionMap = new Map(q.publicOptions.map((o) => [o.id, o.text]));

              const chosenText =
                q.type === 'short'
                  ? ans?.text?.trim() || 'No answer'
                  : ans && ans.selectedOptionIds.length > 0
                  ? ans.selectedOptionIds.map((id) => optionMap.get(id) || id).join(', ')
                  : 'No answer';

              const correctText =
                q.type === 'short'
                  ? ak?.correctText || '—'
                  : ak?.correctOptionIds.map((id) => optionMap.get(id) || id).join(', ') || '—';

              const isCorrect = ans?.isCorrect ?? false;
              const awarded = ans?.pointsAwarded ?? 0;

              return (
                <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 print:text-slate-900 wrap-anywhere min-w-0">
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 mr-2">
                        Q{idx + 1}.
                      </span>
                      {q.text}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      {isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          {q.type === 'truths_lie' ? 'Spotted the lie' : 'Correct'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                          <XCircle className="w-4 h-4" />
                          {q.type === 'truths_lie' ? 'Picked a truth' : 'Incorrect'}
                        </span>
                      )}
                      <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        ({awarded > 0 ? `+${awarded}` : awarded} / {q.points} pts)
                      </span>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/70 rounded-lg p-3 print:bg-slate-50">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Chosen answer</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100 print:text-slate-900">
                        {chosenText}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        {q.type === 'truths_lie' ? 'The lie (correct answer)' : 'Correct answer'}
                      </span>
                      <span className="font-medium text-emerald-800 dark:text-emerald-400">
                        {correctText}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <ConfirmDeleteModal
        isOpen={showDeleteModal}
        title="Delete this response?"
        description="This permanently removes the student's submission and answer breakdown. This action cannot be undone."
        confirmLabel="Delete response"
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
