export type QuizStatus = 'draft' | 'published' | 'paused' | 'closed';

export type QuestionType = 'single' | 'multiple' | 'truefalse' | 'short';

export type FormFieldType = 'text' | 'email' | 'phone' | 'number' | 'dropdown' | 'yesno' | 'select';

export type QuizCardStyle = 'glass' | 'solid' | 'minimal';

export interface QuizTheme {
  primary: string;
  background: string;
  textColor: string;
  buttonTextColor: string;
  logoUrl: string;
  bannerUrl: string;
  backgroundImageUrl: string;
  welcomeCoverUrl?: string;
  cardStyle: QuizCardStyle;
}

export interface QuizDoc {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  welcomeMessage: string;
  thankYouMessage: string;
  resultMessage: string;
  startAt: Date | null;
  endAt: Date | null;
  timeLimitMinutes: number;
  attemptLimitPerEmail: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showScoreImmediately: boolean;
  showAnswersAfterSubmit: boolean;
  passPercent: number;
  accessCodeHash: string;
  theme: QuizTheme;
  slug: string;
  slugCustomized?: boolean;
  status: QuizStatus;
  tabSwitchTracking: boolean;
  responseCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicOption {
  id: string;
  text: string;
  position: number;
}

export interface EditableOption extends PublicOption {
  isCorrect: boolean;
}

export interface QuestionDoc {
  id: string;
  text: string;
  type: QuestionType;
  points: number;
  negativePoints: number;
  timeLimitSeconds: number;
  imageUrl: string;
  position: number;
  publicOptions: PublicOption[];
}

export interface EditableQuestion extends QuestionDoc {
  options: EditableOption[];
  correctText: string;
}

export interface AnswerKeyDoc {
  id: string;
  type: QuestionType;
  correctOptionIds: string[];
  correctText: string;
}

export interface FormFieldDoc {
  id: string;
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  enabled: boolean;
  position: number;
  options: string[];
  isDefault: boolean;
}

export interface DeviceInfo {
  browser: string;
  os: string;
  userAgent: string;
}

export interface QuizResponseDoc {
  id: string;
  respondentDetails: Record<string, string>;
  email: string;
  score: number;
  totalPoints: number;
  percentage: number;
  passed: boolean;
  rank: number;
  startedAt: Date;
  submittedAt: Date;
  durationSeconds: number;
  attemptNumber: number;
  sessionId: string;
  tabSwitchCount: number;
  deviceInfo: DeviceInfo;
  graded?: boolean;
}

export interface ResponseAnswerDoc {
  questionId: string;
  selectedOptionIds: string[];
  text: string;
  isCorrect: boolean;
  pointsAwarded: number;
}

export interface AnswerReviewItem {
  questionId: string;
  questionText: string;
  userAnswerText: string;
  correctAnswerText: string;
  isCorrect: boolean;
  pointsAwarded: number;
  maxPoints: number;
}

export interface SubmissionResult {
  responseId: string;
  thankYouMessage: string;
  resultMessage: string;
  showScoreImmediately: boolean;
  showAnswersAfterSubmit: boolean;
  score?: number;
  totalPoints?: number;
  percentage?: number;
  passed?: boolean;
  rank?: number;
  durationSeconds?: number;
  passPercent?: number;
  answerReview?: AnswerReviewItem[];
  isPreview?: boolean;
  pendingGrading?: boolean;
}

export interface StudentAnswerDraft {
  selectedOptionIds: string[];
  text: string;
}
