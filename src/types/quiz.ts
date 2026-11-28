export type QuizStatus = 'draft' | 'published' | 'paused' | 'closed';

export type QuestionType = 'single' | 'multiple' | 'truefalse' | 'short' | 'truths_lie';

export type FormFieldType = 'text' | 'email' | 'phone' | 'number' | 'dropdown' | 'yesno' | 'select';

export type QuizCardStyle = 'glass' | 'solid' | 'minimal' | 'custom';

export type QuizFontFamily =
  | 'system'
  | 'sans'
  | 'serif'
  | 'rounded'
  | 'mono'
  | 'handwritten';

export type QuizTextAlign = 'left' | 'center' | 'right';

export interface QuizTheme {
  primary: string;
  background: string;
  textColor: string;
  buttonTextColor: string;
  cardColor?: string;
  cardTextColor?: string;
  buttonColor?: string;
  accentColor?: string;
  fontFamily?: QuizFontFamily;
  titleSize?: number;
  bodySize?: number;
  titleBold?: boolean;
  titleItalic?: boolean;
  bodyBold?: boolean;
  bodyItalic?: boolean;
  textAlign?: QuizTextAlign;
  lineSpacing?: number;
  logoUrl: string;
  bannerUrl: string;
  backgroundImageUrl: string;
  backgroundArtworkUrls?: string[];
  welcomeCoverUrl?: string;
  cardStyle: QuizCardStyle;
}

export type FeedbackQuestionType = 'rating' | 'short' | 'long' | 'yesno' | 'choice';

export interface FeedbackConfig {
  enabled: boolean;
  heading: string;
  intro: string;
}

export interface FeedbackQuestionDoc {
  id: string;
  text: string;
  type: FeedbackQuestionType;
  required: boolean;
  position: number;
  options: string[];
}

export interface FeedbackSubmissionDoc {
  id: string;
  responseId: string;
  answers: Record<string, string | number>;
  submittedAt: Date;
}

export interface QuizOrganiser {
  name: string;
  role: string;
  photoUrl: string;
  linkedinUrl: string;
  email: string;
  phone: string;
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
  showLeaderboard?: boolean;
  anonymizeLeaderboard?: boolean;
  privacyNotice?: string;
  quizRules?: string;
  showQuizRules?: boolean;
  showOrganisers?: boolean;
  whatsappGroupUrl?: string;
  organisers?: QuizOrganiser[];
  passPercent: number;
  accessCodeHash: string;
  theme: QuizTheme;
  feedbackConfig?: FeedbackConfig;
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
  questionType?: QuestionType;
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
