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

export type CertificateRule = 'everyone' | 'passed';

export type CertificateDesignMode = 'custom' | 'template';

export type CertificateBackgroundType = 'solid' | 'gradient' | 'image';

export type CertificateCornerStyle = 'square' | 'rounded' | 'ornate';

export interface CertificateElementPosition {
  x: number;
  y: number;
}

export interface CertificateNamePosition {
  x: number;
  y: number;
  width: number;
}

export type CertificateElementType =
  | 'student_name'
  | 'quiz_title'
  | 'score'
  | 'percentage'
  | 'rank'
  | 'date'
  | 'certificate_id'
  | 'organiser_name'
  | 'signature'
  | 'logo'
  | 'custom_text';

export interface CertificateElement {
  id: string;
  type: CertificateElementType;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: QuizTextAlign;
  text?: string;
  width?: number;
}

export type CertificateTypeRuleKind =
  | 'everyone'
  | 'passed'
  | 'min_score'
  | 'min_percent'
  | 'top_n'
  | 'field_match';

export interface CertificateTypeRule {
  kind: CertificateTypeRuleKind;
  value?: number;
  fieldKey?: string;
  fieldValue?: string;
}

export type CertificateTypeDesignMode = 'elements' | 'template' | 'custom';

export interface CertificateType {
  id: string;
  name: string;
  designMode: CertificateTypeDesignMode;
  templateUrl?: string;
  namePos?: CertificateNamePosition;
  elements: CertificateElement[];
  design?: CertificateDesign;
  rule: CertificateTypeRule;
}

export interface CertificateDesign {
  designMode: CertificateDesignMode;
  templateImageUrl: string;
  titleText: string;
  subtitleText: string;
  bodyText: string;
  organiserName: string;
  signatureUrl: string;
  logoUrl: string;
  backgroundType: CertificateBackgroundType;
  backgroundColor: string;
  gradientStartColor: string;
  gradientEndColor: string;
  backgroundImageUrl: string;
  borderColor: string;
  borderWidth: number;
  cornerStyle: CertificateCornerStyle;
  fontFamily: QuizFontFamily;
  titleSize: number;
  subtitleSize: number;
  nameSize: number;
  bodySize: number;
  textColor: string;
  accentColor: string;
  nameColor?: string;
  textAlign: QuizTextAlign;
  titlePosition: CertificateElementPosition;
  namePosition: CertificateElementPosition;
  scorePosition: CertificateElementPosition;
  datePosition?: CertificateElementPosition;
  idPosition: CertificateElementPosition;
  signaturePosition: CertificateElementPosition;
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
  attemptLimitPerEmail: number;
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
  certificateEnabled?: boolean;
  certificateRule?: CertificateRule;
  certificateDesign?: CertificateDesign;
  certificateTemplateUrl?: string;
  certificateNamePos?: CertificateNamePosition;
  certificateElements?: CertificateElement[];
  certificateTypes?: CertificateType[];
  certificatesReleased?: boolean;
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
  certificateTypeId?: string;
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
  email?: string;
  submittedAt?: Date;
  certificateTypeId?: string;
}

export interface StudentAnswerDraft {
  selectedOptionIds: string[];
  text: string;
}
