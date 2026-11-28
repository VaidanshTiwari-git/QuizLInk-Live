import * as XLSX from 'xlsx';
import {
  FeedbackQuestionDoc,
  FeedbackSubmissionDoc,
  FormFieldDoc,
  QuestionDoc,
  QuizResponseDoc,
  ResponseAnswerDoc,
} from '../types/quiz';
import { formatDateTime, formatDuration } from './format';

export interface ExportDataset {
  headers: string[];
  rows: (string | number)[][];
}

export function buildExportDataset(
  responses: QuizResponseDoc[],
  formFields: FormFieldDoc[],
  questions: QuestionDoc[],
  answersByResponseId: Record<string, Record<string, ResponseAnswerDoc>>
): ExportDataset {
  const sortedFields = [...formFields]
    .filter((f) => f.enabled)
    .sort((a, b) => a.position - b.position);
  const sortedQuestions = [...questions].sort((a, b) => a.position - b.position);

  const headers = [
    ...sortedFields.map((f) => f.label),
    'Submitted Time',
    'Duration',
    'Score',
    'Total Points',
    'Percentage (%)',
    'Status',
    ...sortedQuestions.map((q, idx) => `Q${idx + 1}: ${q.text}`),
  ];

  const rows = responses.map((resp) => {
    const fieldValues = sortedFields.map((f) => resp.respondentDetails?.[f.key] ?? '');
    const respAnswers = answersByResponseId[resp.id] || {};

    const questionCells = sortedQuestions.map((q) => {
      const ans = respAnswers[q.id];
      if (!ans) return 'No answer (Incorrect)';
      let chosen = '';
      if (q.type === 'short') {
        chosen = ans.text?.trim() || 'No answer';
      } else {
        const optMap = new Map(q.publicOptions.map((o) => [o.id, o.text]));
        chosen =
          ans.selectedOptionIds.length > 0
            ? ans.selectedOptionIds.map((id) => optMap.get(id) || id).join(', ')
            : 'No answer';
      }
      if (q.type === 'truths_lie') {
        const status = ans.isCorrect ? 'Picked the lie — Correct' : 'Picked a truth — Incorrect';
        return `${chosen} (${status})`;
      }
      return `${chosen} (${ans.isCorrect ? 'Correct' : 'Incorrect'})`;
    });

    return [
      ...fieldValues,
      formatDateTime(resp.submittedAt),
      formatDuration(resp.durationSeconds),
      resp.score,
      resp.totalPoints,
      resp.percentage,
      resp.passed ? 'Pass' : 'Fail',
      ...questionCells,
    ];
  });

  return { headers, rows };
}

export function buildFeedbackExportDataset(
  submissions: FeedbackSubmissionDoc[],
  feedbackQuestions: FeedbackQuestionDoc[]
): ExportDataset {
  const sortedQuestions = [...feedbackQuestions].sort((a, b) => a.position - b.position);
  const headers = [
    'Submitted Time',
    'Response ID',
    ...sortedQuestions.map((q, idx) => `F${idx + 1}: ${q.text}`),
  ];

  const rows = submissions.map((sub) => [
    formatDateTime(sub.submittedAt),
    sub.responseId,
    ...sortedQuestions.map((q) => {
      const val = sub.answers?.[q.id];
      return val !== undefined && val !== null ? String(val) : '';
    }),
  ]);

  return { headers, rows };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, dataset: ExportDataset): void {
  const lines = [
    dataset.headers.map(escapeCsvCell).join(','),
    ...dataset.rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function downloadXlsx(filename: string, dataset: ExportDataset): void {
  const worksheet = XLSX.utils.aoa_to_sheet([dataset.headers, ...dataset.rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Responses');
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
