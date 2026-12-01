import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AnswerKeyDoc,
  AnswerReviewItem,
  CertificateDesign,
  CertificateElement,
  CertificateNamePosition,
  CertificateRule,
  CertificateType,
  EditableQuestion,
  FeedbackConfig,
  FeedbackQuestionDoc,
  FeedbackQuestionType,
  FeedbackSubmissionDoc,
  FormFieldDoc,
  QuestionDoc,
  QuizCardStyle,
  QuizDoc,
  QuizFontFamily,
  QuizOrganiser,
  QuizResponseDoc,
  QuizStatus,
  QuizTextAlign,
  QuizTheme,
  ResponseAnswerDoc,
  StudentAnswerDraft,
  SubmissionResult,
} from '../types/quiz';
import {
  assignCertificateTypesToResponses,
  DEFAULT_CERTIFICATE_DESIGN,
  DEFAULT_CERTIFICATE_NAME_POS,
  sanitizeCertificateDesign,
  sanitizeCertificateElements,
  sanitizeCertificateNamePos,
  sanitizeCertificateTypes,
} from '../utils/certificate';
import { generateId, sha256Hex } from '../utils/crypto';
import { isSafeImageSource, isValidEmail, isValidHttpsUrl, isValidPhone } from '../utils/format';
import {
  buildNumberedSlug,
  slugifyTitle,
  validateCustomSlug,
} from '../utils/slug';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './config';

export const DEFAULT_THEME: QuizTheme = {
  primary: '#1E293B',
  background: '#F8FAFC',
  textColor: '#0F172A',
  buttonTextColor: '#FFFFFF',
  cardColor: '#FFFFFF',
  cardTextColor: '#0F172A',
  buttonColor: '#1E293B',
  accentColor: '#2563EB',
  fontFamily: 'sans',
  titleSize: 28,
  bodySize: 16,
  titleBold: true,
  titleItalic: false,
  bodyBold: false,
  bodyItalic: false,
  textAlign: 'left',
  lineSpacing: 1.5,
  logoUrl: '',
  bannerUrl: '',
  backgroundImageUrl: '',
  welcomeCoverUrl: '',
  cardStyle: 'solid',
};

export const DEFAULT_FEEDBACK_CONFIG: FeedbackConfig = {
  enabled: false,
  heading: 'Share your feedback',
  intro: 'Let us know how this quiz went for you.',
};

export const DEFAULT_PRIVACY_NOTICE =
  'The details entered above and your quiz answers are collected and visible only to the quiz organizer. Once you advance, your answer is locked and cannot be changed. Screenshots and copying are not allowed.';

export const MAX_QUIZ_RULES_LENGTH = 3000;
export const MAX_ORGANISERS_COUNT = 10;

export function sanitizeHttpsUrl(url: string | undefined): string {
  const trimmed = (url || '').trim();
  if (!trimmed || !isValidHttpsUrl(trimmed, false)) return '';
  return trimmed.slice(0, 500);
}

export function sanitizeOrganisers(organisers: QuizOrganiser[] | undefined): QuizOrganiser[] {
  if (!Array.isArray(organisers)) return [];
  return organisers
    .slice(0, MAX_ORGANISERS_COUNT)
    .map((org) => {
      const name = String(org?.name || '').trim().slice(0, 120);
      const role = String(org?.role || '').trim().slice(0, 120);
      const photoUrl = sanitizeImageField(org?.photoUrl);
      const linkedinUrl = sanitizeHttpsUrl(org?.linkedinUrl);
      const rawEmail = String(org?.email || '').trim().slice(0, 254);
      const email = rawEmail && isValidEmail(rawEmail) ? rawEmail : '';
      const rawPhone = String(org?.phone || '').trim().slice(0, 32);
      const phone = rawPhone && isValidPhone(rawPhone) ? rawPhone : '';
      return {
        name,
        role,
        photoUrl,
        linkedinUrl,
        email,
        phone,
      };
    })
    .filter((org) => Boolean(org.name));
}

function sanitizeImageField(url: string | undefined): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (!isSafeImageSource(trimmed)) return '';
  const normalized = trimmed.replace(
    /^data:image\/(jpeg|png|webp|gif);base64,/i,
    (_, fmt: string) => `data:image/${fmt.toLowerCase()};base64,`
  );
  return normalized.slice(0, 420_000);
}

function sanitizeThemeColor(value: string | undefined, fallback: string): string {
  const trimmed = (value || '').trim();
  if (trimmed.length >= 4 && trimmed.length <= 24) {
    return trimmed;
  }
  return fallback;
}

function buildSanitizedTheme(theme: QuizTheme): Record<string, unknown> {
  const cleanArtworkUrls = (theme.backgroundArtworkUrls || [])
    .map((u) => sanitizeImageField(u))
    .filter(Boolean)
    .slice(0, 5);

  const cardColor = sanitizeThemeColor(theme.cardColor, DEFAULT_THEME.cardColor || '#FFFFFF');
  const cardTextColor = sanitizeThemeColor(
    theme.cardTextColor,
    sanitizeThemeColor(theme.textColor, DEFAULT_THEME.cardTextColor || '#0F172A')
  );
  const buttonColor = sanitizeThemeColor(
    theme.buttonColor,
    sanitizeThemeColor(theme.primary, DEFAULT_THEME.buttonColor || '#1E293B')
  );
  const accentColor = sanitizeThemeColor(
    theme.accentColor,
    sanitizeThemeColor(theme.primary, DEFAULT_THEME.accentColor || '#2563EB')
  );

  const validFonts: QuizFontFamily[] = ['system', 'sans', 'serif', 'rounded', 'mono', 'handwritten'];
  const validAligns: QuizTextAlign[] = ['left', 'center', 'right'];
  const validCardStyles: QuizCardStyle[] = ['glass', 'solid', 'minimal', 'custom'];

  const safeFontFamily: QuizFontFamily = validFonts.includes(theme.fontFamily as QuizFontFamily)
    ? (theme.fontFamily as QuizFontFamily)
    : 'sans';
  const safeTextAlign: QuizTextAlign = validAligns.includes(theme.textAlign as QuizTextAlign)
    ? (theme.textAlign as QuizTextAlign)
    : 'left';
  const safeCardStyle: QuizCardStyle = validCardStyles.includes(theme.cardStyle as QuizCardStyle)
    ? theme.cardStyle
    : 'solid';

  const safeTitleSize = Math.max(18, Math.min(48, Math.round(Number(theme.titleSize ?? 28) || 28)));
  const safeBodySize = Math.max(12, Math.min(24, Math.round(Number(theme.bodySize ?? 16) || 16)));
  const safeLineSpacing = Math.max(
    1.2,
    Math.min(2.0, Math.round((Number(theme.lineSpacing ?? 1.5) || 1.5) * 100) / 100)
  );

  return {
    primary: sanitizeThemeColor(theme.primary, buttonColor),
    background: sanitizeThemeColor(theme.background, DEFAULT_THEME.background),
    textColor: sanitizeThemeColor(theme.textColor, cardTextColor),
    buttonTextColor: sanitizeThemeColor(theme.buttonTextColor, DEFAULT_THEME.buttonTextColor),
    cardColor,
    cardTextColor,
    buttonColor,
    accentColor,
    fontFamily: safeFontFamily,
    titleSize: safeTitleSize,
    bodySize: safeBodySize,
    titleBold: theme.titleBold !== undefined ? Boolean(theme.titleBold) : true,
    titleItalic: Boolean(theme.titleItalic),
    bodyBold: Boolean(theme.bodyBold),
    bodyItalic: Boolean(theme.bodyItalic),
    textAlign: safeTextAlign,
    lineSpacing: safeLineSpacing,
    logoUrl: sanitizeImageField(theme.logoUrl),
    bannerUrl: sanitizeImageField(theme.bannerUrl),
    backgroundImageUrl: sanitizeImageField(theme.backgroundImageUrl),
    ...(cleanArtworkUrls.length > 0 ? { backgroundArtworkUrls: cleanArtworkUrls } : {}),
    welcomeCoverUrl: sanitizeImageField(theme.welcomeCoverUrl),
    cardStyle: safeCardStyle,
  };
}

export function createDefaultFormFields(): FormFieldDoc[] {
  return [
    {
      id: 'field_full_name',
      key: 'full_name',
      label: 'Full name',
      type: 'text',
      required: true,
      enabled: true,
      position: 0,
      options: [],
      isDefault: true,
    },
    {
      id: 'field_email',
      key: 'email',
      label: 'Email',
      type: 'email',
      required: true,
      enabled: true,
      position: 1,
      options: [],
      isDefault: true,
    },
    {
      id: 'field_phone',
      key: 'phone',
      label: 'Phone number',
      type: 'phone',
      required: false,
      enabled: false,
      position: 2,
      options: [],
      isDefault: true,
    },
    {
      id: 'field_class',
      key: 'class',
      label: 'Class',
      type: 'text',
      required: false,
      enabled: false,
      position: 3,
      options: [],
      isDefault: true,
    },
    {
      id: 'field_course_branch',
      key: 'course_branch',
      label: 'Course/Branch',
      type: 'text',
      required: false,
      enabled: false,
      position: 4,
      options: [],
      isDefault: true,
    },
    {
      id: 'field_roll_number',
      key: 'roll_number',
      label: 'Roll number',
      type: 'text',
      required: false,
      enabled: false,
      position: 5,
      options: [],
      isDefault: true,
    },
    {
      id: 'field_college_id',
      key: 'college_id',
      label: 'College ID',
      type: 'text',
      required: false,
      enabled: false,
      position: 6,
      options: [],
      isDefault: true,
    },
  ];
}

function toDate(val: unknown): Date {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return new Date();
}

function toNullableDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

export function normalizeAttemptLimitPerEmail(value: unknown): number {
  if (value === true) return 1;
  if (value === false) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.round(value);
    if (rounded <= 0) return 0;
    return Math.min(50, rounded);
  }
  return 1;
}

function mapQuizDoc(id: string, data: Record<string, unknown>): QuizDoc {
  const themeRaw = (data.theme as Record<string, unknown>) || {};
  const feedbackRaw = (data.feedbackConfig as Record<string, unknown>) || {};
  const validFonts: QuizFontFamily[] = ['system', 'sans', 'serif', 'rounded', 'mono', 'handwritten'];
  const validAligns: QuizTextAlign[] = ['left', 'center', 'right'];
  const validCardStyles: QuizCardStyle[] = ['glass', 'solid', 'minimal', 'custom'];

  const fontFamily = validFonts.includes(String(themeRaw.fontFamily) as QuizFontFamily)
    ? (String(themeRaw.fontFamily) as QuizFontFamily)
    : DEFAULT_THEME.fontFamily;
  const textAlign = validAligns.includes(String(themeRaw.textAlign) as QuizTextAlign)
    ? (String(themeRaw.textAlign) as QuizTextAlign)
    : DEFAULT_THEME.textAlign;
  const cardStyle = validCardStyles.includes(String(themeRaw.cardStyle) as QuizCardStyle)
    ? (String(themeRaw.cardStyle) as QuizCardStyle)
    : 'solid';

  const primary = String(themeRaw.primary || DEFAULT_THEME.primary);
  const textColor = String(themeRaw.textColor || DEFAULT_THEME.textColor);

  return {
    id,
    ownerId: String(data.ownerId || ''),
    title: String(data.title || 'Untitled Quiz'),
    description: String(data.description || ''),
    welcomeMessage: String(data.welcomeMessage || ''),
    thankYouMessage: String(data.thankYouMessage || ''),
    resultMessage: String(data.resultMessage || ''),
    startAt: toNullableDate(data.startAt),
    endAt: toNullableDate(data.endAt),
    timeLimitMinutes: Number(data.timeLimitMinutes || 0),
    attemptLimitPerEmail: normalizeAttemptLimitPerEmail(data.attemptLimitPerEmail),
    shuffleQuestions: Boolean(data.shuffleQuestions),
    shuffleOptions: Boolean(data.shuffleOptions),
    showScoreImmediately: Boolean(data.showScoreImmediately),
    showAnswersAfterSubmit: Boolean(data.showAnswersAfterSubmit),
    showLeaderboard: Boolean(data.showLeaderboard),
    anonymizeLeaderboard: Boolean(data.anonymizeLeaderboard),
    privacyNotice:
      data.privacyNotice !== undefined && data.privacyNotice !== null
        ? String(data.privacyNotice)
        : DEFAULT_PRIVACY_NOTICE,
    quizRules:
      typeof data.quizRules === 'string'
        ? data.quizRules.slice(0, MAX_QUIZ_RULES_LENGTH)
        : '',
    showQuizRules: Boolean(data.showQuizRules),
    showOrganisers: Boolean(data.showOrganisers),
    whatsappGroupUrl: sanitizeHttpsUrl(
      typeof data.whatsappGroupUrl === 'string' ? data.whatsappGroupUrl : ''
    ),
    organisers: sanitizeOrganisers(
      Array.isArray(data.organisers) ? (data.organisers as QuizOrganiser[]) : []
    ),
    passPercent: Number(data.passPercent ?? 50),
    accessCodeHash: String(data.accessCodeHash || ''),
    theme: {
      primary,
      background: String(themeRaw.background || DEFAULT_THEME.background),
      textColor,
      buttonTextColor: String(themeRaw.buttonTextColor || DEFAULT_THEME.buttonTextColor),
      cardColor: String(themeRaw.cardColor || DEFAULT_THEME.cardColor),
      cardTextColor: String(themeRaw.cardTextColor || textColor),
      buttonColor: String(themeRaw.buttonColor || primary),
      accentColor: String(themeRaw.accentColor || primary),
      fontFamily,
      titleSize: Math.max(18, Math.min(48, Number(themeRaw.titleSize ?? DEFAULT_THEME.titleSize) || 28)),
      bodySize: Math.max(12, Math.min(24, Number(themeRaw.bodySize ?? DEFAULT_THEME.bodySize) || 16)),
      titleBold: themeRaw.titleBold !== undefined ? Boolean(themeRaw.titleBold) : DEFAULT_THEME.titleBold,
      titleItalic: Boolean(themeRaw.titleItalic),
      bodyBold: Boolean(themeRaw.bodyBold),
      bodyItalic: Boolean(themeRaw.bodyItalic),
      textAlign,
      lineSpacing: Math.max(1.2, Math.min(2.0, Number(themeRaw.lineSpacing ?? DEFAULT_THEME.lineSpacing) || 1.5)),
      logoUrl: String(themeRaw.logoUrl || ''),
      bannerUrl: String(themeRaw.bannerUrl || ''),
      backgroundImageUrl: String(themeRaw.backgroundImageUrl || ''),
      backgroundArtworkUrls: Array.isArray(themeRaw.backgroundArtworkUrls)
        ? themeRaw.backgroundArtworkUrls.map(String).filter(Boolean).slice(0, 5)
        : [],
      welcomeCoverUrl: String(themeRaw.welcomeCoverUrl || ''),
      cardStyle,
    },
    feedbackConfig: {
      enabled: Boolean(feedbackRaw.enabled),
      heading: String(feedbackRaw.heading ?? DEFAULT_FEEDBACK_CONFIG.heading),
      intro: String(feedbackRaw.intro ?? DEFAULT_FEEDBACK_CONFIG.intro),
    },
    certificateEnabled: Boolean(data.certificateEnabled),
    certificateRule: data.certificateRule === 'everyone' ? 'everyone' : 'passed',
    certificateDesign: sanitizeCertificateDesign(
      data.certificateDesign as Partial<CertificateDesign> | undefined
    ),
    certificateTemplateUrl: sanitizeImageField(
      typeof data.certificateTemplateUrl === 'string' ? data.certificateTemplateUrl : ''
    ),
    certificateNamePos: sanitizeCertificateNamePos(
      data.certificateNamePos as Partial<CertificateNamePosition> | undefined
    ),
    certificateElements: sanitizeCertificateElements(data.certificateElements),
    certificateTypes: sanitizeCertificateTypes(data.certificateTypes),
    certificatesReleased:
      data.certificatesReleased === undefined ? undefined : Boolean(data.certificatesReleased),
    slug: String(data.slug || ''),
    slugCustomized: Boolean(data.slugCustomized),
    status: (data.status as QuizStatus) || 'draft',
    tabSwitchTracking: Boolean(data.tabSwitchTracking),
    responseCount: Number(data.responseCount || 0),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function isSlugAvailableForQuiz(
  rawSlug: string,
  quizId: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const validation = validateCustomSlug(rawSlug);
  if (!validation.valid) {
    return {
      available: false,
      normalized: validation.normalized,
      reason: validation.error,
    };
  }

  try {
    const slugSnap = await getDoc(doc(db, 'slugs', validation.normalized));
    if (!slugSnap.exists()) {
      return { available: true, normalized: validation.normalized };
    }
    const existingQuizId = String(slugSnap.data().quizId || '');
    if (existingQuizId === quizId) {
      return { available: true, normalized: validation.normalized };
    }
    return {
      available: false,
      normalized: validation.normalized,
      reason: 'That link is already used by another quiz. Try another name.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `slugs/${validation.normalized}`);
  }
}

export async function generateUniqueSlugFromTitle(
  title: string,
  quizId?: string
): Promise<string> {
  const base = slugifyTitle(title);

  const isFree = async (candidate: string): Promise<boolean> => {
    const snap = await getDoc(doc(db, 'slugs', candidate));
    if (!snap.exists()) return true;
    return Boolean(quizId && snap.data().quizId === quizId);
  };

  if (await isFree(base)) {
    return base;
  }

  for (let num = 2; num <= 50; num++) {
    const candidate = buildNumberedSlug(base, num);
    if (await isFree(candidate)) {
      return candidate;
    }
  }

  return buildNumberedSlug(base, Math.floor(1000 + Math.random() * 9000));
}

export async function claimQuizSlugTransaction(params: {
  quizId: string;
  ownerId: string;
  newSlug: string;
  markCustomized: boolean;
  preserveRedirect?: boolean;
}): Promise<string> {
  const validation = validateCustomSlug(params.newSlug);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid quiz link.');
  }

  const normalized = validation.normalized;
  const path = `slugs/${normalized}`;

  try {
    await runTransaction(db, async (tx) => {
      const quizRef = doc(db, 'quizzes', params.quizId);
      const newSlugRef = doc(db, 'slugs', normalized);

      const [quizSnap, newSlugSnap] = await Promise.all([
        tx.get(quizRef),
        tx.get(newSlugRef),
      ]);

      if (!quizSnap.exists()) {
        throw new Error('Quiz not found.');
      }
      const quizData = quizSnap.data();
      if (quizData.ownerId !== params.ownerId) {
        throw new Error('You do not have permission to change this quiz link.');
      }

      if (newSlugSnap.exists() && newSlugSnap.data().quizId !== params.quizId) {
        throw new Error('That quiz link is already taken. Please choose a different link.');
      }

      const oldSlug = String(quizData.slug || '');
      const hasOldSlug = Boolean(oldSlug && oldSlug !== normalized);
      const oldSlugRef = hasOldSlug ? doc(db, 'slugs', oldSlug) : null;
      const oldSlugSnap = oldSlugRef ? await tx.get(oldSlugRef) : null;

      const shouldPreserveRedirect =
        params.preserveRedirect ?? quizData.status !== 'draft';

      if (
        oldSlugRef &&
        oldSlugSnap &&
        oldSlugSnap.exists() &&
        oldSlugSnap.data().quizId === params.quizId
      ) {
        if (shouldPreserveRedirect) {
          tx.update(oldSlugRef, {
            isRedirect: true,
            targetSlug: normalized,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.delete(oldSlugRef);
        }
      }

      if (newSlugSnap.exists()) {
        tx.update(newSlugRef, {
          isRedirect: false,
          targetSlug: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(newSlugRef, {
          quizId: params.quizId,
          ownerId: params.ownerId,
          isRedirect: false,
          targetSlug: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(quizRef, {
        slug: normalized,
        slugCustomized: params.markCustomized,
        updatedAt: serverTimestamp(),
      });
    });

    return normalized;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('already taken') ||
        err.message.includes('Invalid') ||
        err.message.includes('permission') ||
        err.message.includes('not found'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listOwnerQuizzes(ownerId: string): Promise<QuizDoc[]> {
  const path = 'quizzes';
  try {
    const q = query(
      collection(db, 'quizzes'),
      where('ownerId', '==', ownerId)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapQuizDoc(d.id, d.data()))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeOwnerQuizzes(
  ownerId: string,
  onData: (quizzes: QuizDoc[]) => void
): Unsubscribe {
  const path = 'quizzes';
  const q = query(collection(db, 'quizzes'), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const quizzes = snap.docs
        .map((d) => mapQuizDoc(d.id, d.data()))
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      onData(quizzes);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createNewQuiz(ownerId: string): Promise<string> {
  const quizId = generateId('qz');
  const quizPath = `quizzes/${quizId}`;
  try {
    const quizRef = doc(db, 'quizzes', quizId);
    await setDoc(quizRef, {
      ownerId,
      title: 'Untitled Quiz',
      description: '',
      welcomeMessage: 'Welcome! Please fill in your details below to begin.',
      thankYouMessage: 'Thank you for completing this assessment.',
      resultMessage: 'Your submission has been recorded.',
      startAt: null,
      endAt: null,
      timeLimitMinutes: 0,
      attemptLimitPerEmail: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showScoreImmediately: true,
      showAnswersAfterSubmit: false,
      showLeaderboard: false,
      anonymizeLeaderboard: false,
      privacyNotice: DEFAULT_PRIVACY_NOTICE,
      quizRules: '',
      showQuizRules: false,
      showOrganisers: false,
      whatsappGroupUrl: '',
      organisers: [],
      passPercent: 50,
      accessCodeHash: '',
      theme: DEFAULT_THEME,
      certificateEnabled: false,
      certificateRule: 'passed',
      certificateDesign: DEFAULT_CERTIFICATE_DESIGN,
      certificateTemplateUrl: '',
      certificateNamePos: DEFAULT_CERTIFICATE_NAME_POS,
      certificateElements: [],
      certificateTypes: [],
      certificatesReleased: true,
      slug: '',
      slugCustomized: false,
      status: 'draft',
      tabSwitchTracking: false,
      responseCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    const defaultFields = createDefaultFormFields();
    for (const f of defaultFields) {
      batch.set(doc(db, 'quizzes', quizId, 'formFields', f.id), {
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        enabled: f.enabled,
        position: f.position,
        options: f.options,
        isDefault: f.isDefault,
      });
    }

    // Create 1 starter question
    const qId = generateId('q');
    const opt1Id = generateId('opt');
    const opt2Id = generateId('opt');
    batch.set(doc(db, 'quizzes', quizId, 'questions', qId), {
      text: 'Sample Question: Which planet is closest to the Sun?',
      type: 'single',
      points: 1,
      negativePoints: 0,
      timeLimitSeconds: 0,
      imageUrl: '',
      position: 0,
      publicOptions: [
        { id: opt1Id, text: 'Mercury', position: 0 },
        { id: opt2Id, text: 'Venus', position: 1 },
      ],
    });
    batch.set(doc(db, 'quizzes', quizId, 'options', opt1Id), {
      questionId: qId,
      text: 'Mercury',
      isCorrect: true,
      position: 0,
    });
    batch.set(doc(db, 'quizzes', quizId, 'options', opt2Id), {
      questionId: qId,
      text: 'Venus',
      isCorrect: false,
      position: 1,
    });
    batch.set(doc(db, 'quizzes', quizId, 'answerKeys', qId), {
      type: 'single',
      correctOptionIds: [opt1Id],
      correctText: '',
    });

    await batch.commit();

    // Claim initial title-based slug cleanly
    try {
      const initialSlug = await generateUniqueSlugFromTitle('Untitled Quiz', quizId);
      await claimQuizSlugTransaction({
        quizId,
        ownerId,
        newSlug: initialSlug,
        markCustomized: false,
        preserveRedirect: false,
      });
    } catch {
      // Non-fatal if slug claim fails on draft creation; publish will claim one
    }

    return quizId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, quizPath);
  }
}

export async function getQuizById(quizId: string): Promise<QuizDoc | null> {
  const path = `quizzes/${quizId}`;
  try {
    const snap = await getDoc(doc(db, 'quizzes', quizId));
    if (!snap.exists()) return null;
    return mapQuizDoc(snap.id, snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function getQuizBuilderData(quizId: string): Promise<{
  quiz: QuizDoc;
  questions: EditableQuestion[];
  formFields: FormFieldDoc[];
  feedbackQuestions: FeedbackQuestionDoc[];
} | null> {
  const path = `quizzes/${quizId}`;
  try {
    const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
    if (!quizSnap.exists()) return null;
    const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());

    const [qSnap, optSnap, akSnap, ffSnap, fbSnap] = await Promise.all([
      getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
      getDocs(collection(db, 'quizzes', quizId, 'options')),
      getDocs(collection(db, 'quizzes', quizId, 'answerKeys')),
      getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
      getDocs(query(collection(db, 'quizzes', quizId, 'feedbackForm'), orderBy('position', 'asc'))),
    ]);

    const optionsByQuestion = new Map<string, EditableQuestion['options']>();
    for (const d of optSnap.docs) {
      const data = d.data();
      const qId = String(data.questionId || '');
      const list = optionsByQuestion.get(qId) || [];
      list.push({
        id: d.id,
        text: String(data.text || ''),
        isCorrect: Boolean(data.isCorrect),
        position: Number(data.position || 0),
      });
      optionsByQuestion.set(qId, list);
    }

    const akMap = new Map<string, AnswerKeyDoc>();
    for (const d of akSnap.docs) {
      const data = d.data();
      akMap.set(d.id, {
        id: d.id,
        type: data.type,
        correctOptionIds: Array.isArray(data.correctOptionIds) ? data.correctOptionIds : [],
        correctText: String(data.correctText || ''),
      });
    }

    const questions: EditableQuestion[] = qSnap.docs.map((d) => {
      const data = d.data();
      const ak = akMap.get(d.id);
      const opts = (optionsByQuestion.get(d.id) || []).sort((a, b) => a.position - b.position);
      const fallbackOpts =
        opts.length > 0
          ? opts
          : ((data.publicOptions as QuestionDoc['publicOptions']) || []).map((po) => ({
              ...po,
              isCorrect: ak?.correctOptionIds.includes(po.id) || false,
            }));

      return {
        id: d.id,
        text: String(data.text || ''),
        type: data.type,
        points: Number(data.points ?? 1),
        negativePoints: Number(data.negativePoints ?? 0),
        timeLimitSeconds: Number(data.timeLimitSeconds ?? 0),
        imageUrl: String(data.imageUrl || ''),
        position: Number(data.position ?? 0),
        publicOptions: (data.publicOptions as QuestionDoc['publicOptions']) || [],
        options: fallbackOpts,
        correctText: ak?.correctText || '',
      };
    });

    const formFields: FormFieldDoc[] = ffSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        key: String(data.key || d.id),
        label: String(data.label || ''),
        type: data.type,
        required: Boolean(data.required),
        enabled: Boolean(data.enabled),
        position: Number(data.position ?? 0),
        options: Array.isArray(data.options) ? data.options.map(String) : [],
        isDefault: Boolean(data.isDefault),
      };
    });

    const validFeedbackTypes: FeedbackQuestionType[] = ['rating', 'short', 'long', 'yesno', 'choice'];
    const feedbackQuestions: FeedbackQuestionDoc[] = fbSnap.docs.map((d) => {
      const data = d.data();
      const qType = validFeedbackTypes.includes(String(data.type) as FeedbackQuestionType)
        ? (String(data.type) as FeedbackQuestionType)
        : 'short';
      return {
        id: d.id,
        text: String(data.text || ''),
        type: qType,
        required: Boolean(data.required),
        position: Number(data.position ?? 0),
        options: Array.isArray(data.options) ? data.options.map(String) : [],
      };
    });

    return { quiz, questions, formFields, feedbackQuestions };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveQuizDraft(
  quizId: string,
  quizPatch: {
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
    tabSwitchTracking: boolean;
  },
  questions: EditableQuestion[],
  formFields: FormFieldDoc[],
  slugSync?: {
    ownerId: string;
    status: QuizStatus;
    currentSlug: string;
    slugCustomized?: boolean;
  },
  feedbackQuestions?: FeedbackQuestionDoc[]
): Promise<string | undefined> {
  const path = `quizzes/${quizId}`;
  try {
    const cleanTitle = quizPatch.title.trim().slice(0, 160) || 'Untitled Quiz';

    await updateDoc(doc(db, 'quizzes', quizId), {
      title: cleanTitle,
      description: quizPatch.description.slice(0, 2000),
      welcomeMessage: quizPatch.welcomeMessage.slice(0, 2000),
      thankYouMessage: quizPatch.thankYouMessage.slice(0, 2000),
      resultMessage: quizPatch.resultMessage.slice(0, 2000),
      startAt: quizPatch.startAt ? Timestamp.fromDate(quizPatch.startAt) : null,
      endAt: quizPatch.endAt ? Timestamp.fromDate(quizPatch.endAt) : null,
      timeLimitMinutes: Math.max(0, Math.min(1440, Number(quizPatch.timeLimitMinutes) || 0)),
      attemptLimitPerEmail: normalizeAttemptLimitPerEmail(quizPatch.attemptLimitPerEmail),
      shuffleQuestions: Boolean(quizPatch.shuffleQuestions),
      shuffleOptions: Boolean(quizPatch.shuffleOptions),
      showScoreImmediately: Boolean(quizPatch.showScoreImmediately),
      showAnswersAfterSubmit: Boolean(quizPatch.showAnswersAfterSubmit),
      showLeaderboard: Boolean(quizPatch.showLeaderboard),
      anonymizeLeaderboard: Boolean(quizPatch.anonymizeLeaderboard),
      privacyNotice: (quizPatch.privacyNotice ?? DEFAULT_PRIVACY_NOTICE).slice(0, 1000),
      quizRules: (quizPatch.quizRules ?? '').slice(0, MAX_QUIZ_RULES_LENGTH),
      showQuizRules: Boolean(quizPatch.showQuizRules),
      showOrganisers: Boolean(quizPatch.showOrganisers),
      whatsappGroupUrl: sanitizeHttpsUrl(quizPatch.whatsappGroupUrl),
      organisers: sanitizeOrganisers(quizPatch.organisers),
      passPercent: Math.max(0, Math.min(100, Number(quizPatch.passPercent) || 0)),
      accessCodeHash: quizPatch.accessCodeHash.slice(0, 128),
      theme: buildSanitizedTheme(quizPatch.theme),
      ...(quizPatch.feedbackConfig
        ? {
            feedbackConfig: {
              enabled: Boolean(quizPatch.feedbackConfig.enabled),
              heading: (quizPatch.feedbackConfig.heading || '').slice(0, 160),
              intro: (quizPatch.feedbackConfig.intro || '').slice(0, 1000),
            },
          }
        : {}),
      ...(quizPatch.certificateEnabled !== undefined
        ? { certificateEnabled: Boolean(quizPatch.certificateEnabled) }
        : {}),
      ...(quizPatch.certificateRule !== undefined
        ? {
            certificateRule:
              quizPatch.certificateRule === 'everyone' ? 'everyone' : 'passed',
          }
        : {}),
      ...(quizPatch.certificateDesign !== undefined
        ? {
            certificateDesign: sanitizeCertificateDesign(quizPatch.certificateDesign),
          }
        : {}),
      ...(quizPatch.certificateTemplateUrl !== undefined
        ? {
            certificateTemplateUrl: sanitizeImageField(quizPatch.certificateTemplateUrl),
          }
        : {}),
      ...(quizPatch.certificateNamePos !== undefined
        ? {
            certificateNamePos: sanitizeCertificateNamePos(quizPatch.certificateNamePos),
          }
        : {}),
      ...(quizPatch.certificateElements !== undefined
        ? {
            certificateElements: sanitizeCertificateElements(quizPatch.certificateElements),
          }
        : {}),
      ...(quizPatch.certificateTypes !== undefined
        ? {
            certificateTypes: sanitizeCertificateTypes(quizPatch.certificateTypes),
          }
        : {}),
      ...(quizPatch.certificatesReleased !== undefined
        ? {
            certificatesReleased: Boolean(quizPatch.certificatesReleased),
          }
        : {}),
      tabSwitchTracking: Boolean(quizPatch.tabSwitchTracking),
      updatedAt: serverTimestamp(),
    });

    // Fetch existing subcollection IDs to delete removed docs cleanly
    const [existingQ, existingOpt, existingAk, existingFf, existingFb] = await Promise.all([
      getDocs(collection(db, 'quizzes', quizId, 'questions')),
      getDocs(collection(db, 'quizzes', quizId, 'options')),
      getDocs(collection(db, 'quizzes', quizId, 'answerKeys')),
      getDocs(collection(db, 'quizzes', quizId, 'formFields')),
      feedbackQuestions !== undefined
        ? getDocs(collection(db, 'quizzes', quizId, 'feedbackForm'))
        : Promise.resolve(null),
    ]);

    const keepQIds = new Set(questions.map((q) => q.id));
    const keepOptIds = new Set(
      questions.flatMap((q) => (q.type === 'short' ? [] : q.options.map((o) => o.id)))
    );
    const keepFfIds = new Set(formFields.map((f) => f.id));

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const d of existingQ.docs) {
      if (!keepQIds.has(d.id)) {
        ops.push((b) => b.delete(d.ref));
      }
    }
    for (const d of existingAk.docs) {
      if (!keepQIds.has(d.id)) {
        ops.push((b) => b.delete(d.ref));
      }
    }
    for (const d of existingOpt.docs) {
      if (!keepOptIds.has(d.id)) {
        ops.push((b) => b.delete(d.ref));
      }
    }
    for (const d of existingFf.docs) {
      if (!keepFfIds.has(d.id)) {
        ops.push((b) => b.delete(d.ref));
      }
    }

    if (feedbackQuestions !== undefined && existingFb) {
      const keepFbIds = new Set(feedbackQuestions.map((fq) => fq.id));
      for (const d of existingFb.docs) {
        if (!keepFbIds.has(d.id)) {
          ops.push((b) => b.delete(d.ref));
        }
      }
    }

    questions.forEach((q, qIndex) => {
      const normalizedOpts =
        q.type === 'short'
          ? []
          : q.options.slice(0, 20).map((o, oIndex) => ({
              id: o.id,
              text: (o.text || `Option ${oIndex + 1}`).slice(0, 500),
              isCorrect: Boolean(o.isCorrect),
              position: oIndex,
            }));

      const publicOptions = normalizedOpts.map(({ id, text, position }) => ({
        id,
        text,
        position,
      }));

      const correctOptionIds = normalizedOpts.filter((o) => o.isCorrect).map((o) => o.id);

      ops.push((b) =>
        b.set(doc(db, 'quizzes', quizId, 'questions', q.id), {
          text: (q.text || 'Untitled Question').slice(0, 2000),
          type: q.type,
          points: Math.max(0, Math.min(1000, Number(q.points) || 0)),
          negativePoints: Math.max(0, Math.min(1000, Number(q.negativePoints) || 0)),
          timeLimitSeconds: Math.max(0, Math.min(3600, Number(q.timeLimitSeconds) || 0)),
          imageUrl: sanitizeImageField(q.imageUrl),
          position: qIndex,
          publicOptions,
        })
      );

      ops.push((b) =>
        b.set(doc(db, 'quizzes', quizId, 'answerKeys', q.id), {
          type: q.type,
          correctOptionIds,
          correctText: q.type === 'short' ? (q.correctText || '').slice(0, 500) : '',
        })
      );

      for (const opt of normalizedOpts) {
        ops.push((b) =>
          b.set(doc(db, 'quizzes', quizId, 'options', opt.id), {
            questionId: q.id,
            text: opt.text,
            isCorrect: opt.isCorrect,
            position: opt.position,
          })
        );
      }
    });

    formFields.forEach((f, idx) => {
      const isEmail = f.type === 'email' || f.key === 'email';
      ops.push((b) =>
        b.set(doc(db, 'quizzes', quizId, 'formFields', f.id), {
          key: f.key.slice(0, 64),
          label: (f.label || 'Field').slice(0, 120),
          type: f.type,
          required: isEmail ? true : Boolean(f.required),
          enabled: isEmail ? true : Boolean(f.enabled),
          position: idx,
          options: f.options.slice(0, 100),
          isDefault: Boolean(f.isDefault),
        })
      );
    });

    if (feedbackQuestions !== undefined) {
      feedbackQuestions.slice(0, 50).forEach((fq, idx) => {
        const cleanOptions =
          fq.type === 'choice'
            ? fq.options.map((o) => o.trim()).filter(Boolean).slice(0, 50)
            : [];
        ops.push((b) =>
          b.set(doc(db, 'quizzes', quizId, 'feedbackForm', fq.id), {
            text: (fq.text || 'Feedback question').slice(0, 500),
            type: fq.type,
            required: Boolean(fq.required),
            position: idx,
            options: cleanOptions,
          })
        );
      });
    }

    // Commit in chunks of 400 (Firestore batch limit is 500)
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }

    // Keep draft slug synced to title unless owner customized the slug
    if (slugSync && slugSync.status === 'draft' && !slugSync.slugCustomized) {
      const expectedBase = slugifyTitle(cleanTitle);
      const current = slugSync.currentSlug || '';
      const alreadyMatchesTitle =
        current === expectedBase ||
        (current.startsWith(`${expectedBase}-`) && /^\d+$/.test(current.slice(expectedBase.length + 1)));

      if (!current || !alreadyMatchesTitle) {
        const nextSlug = await generateUniqueSlugFromTitle(cleanTitle, quizId);
        return await claimQuizSlugTransaction({
          quizId,
          ownerId: slugSync.ownerId,
          newSlug: nextSlug,
          markCustomized: false,
          preserveRedirect: false,
        });
      }
      return current;
    }

    return slugSync?.currentSlug;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function publishQuiz(
  quizId: string,
  ownerId: string,
  existingSlug?: string
): Promise<string> {
  const path = `quizzes/${quizId}`;
  try {
    const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
    if (!quizSnap.exists()) {
      throw new Error('Quiz not found.');
    }
    const quizData = quizSnap.data();
    const title = String(quizData.title || 'Untitled Quiz');
    const slugCustomized = Boolean(quizData.slugCustomized);
    let slug = String(quizData.slug || existingSlug || '');

    const titleBase = slugifyTitle(title);
    const slugMatchesTitle =
      Boolean(slug) &&
      (slug === titleBase ||
        (slug.startsWith(`${titleBase}-`) && /^\d+$/.test(slug.slice(titleBase.length + 1))));

    if (!slug || (!slugCustomized && !slugMatchesTitle)) {
      const candidate = await generateUniqueSlugFromTitle(title, quizId);
      slug = await claimQuizSlugTransaction({
        quizId,
        ownerId,
        newSlug: candidate,
        markCustomized: slugCustomized,
        preserveRedirect: false,
      });
    } else {
      // Ensure slug mapping doc exists for this quiz
      const slugRef = doc(db, 'slugs', slug);
      const slugDoc = await getDoc(slugRef);
      if (!slugDoc.exists()) {
        await setDoc(slugRef, {
          quizId,
          ownerId,
          isRedirect: false,
          targetSlug: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await updateDoc(doc(db, 'quizzes', quizId), {
      status: 'published',
      slug,
      slugCustomized,
      updatedAt: serverTimestamp(),
    });
    return slug;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateQuizStatus(quizId: string, status: QuizStatus): Promise<void> {
  const path = `quizzes/${quizId}`;
  try {
    await updateDoc(doc(db, 'quizzes', quizId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function duplicateQuiz(quizId: string, ownerId: string): Promise<string> {
  const path = `quizzes/${quizId}`;
  try {
    const data = await getQuizBuilderData(quizId);
    if (!data) throw new Error('Quiz not found');

    const newQuizId = generateId('qz');
    const copyTitle = `${data.quiz.title} (Copy)`.slice(0, 160);
    await setDoc(doc(db, 'quizzes', newQuizId), {
      ownerId,
      title: copyTitle,
      description: data.quiz.description.slice(0, 2000),
      welcomeMessage: data.quiz.welcomeMessage.slice(0, 2000),
      thankYouMessage: data.quiz.thankYouMessage.slice(0, 2000),
      resultMessage: data.quiz.resultMessage.slice(0, 2000),
      startAt: data.quiz.startAt ? Timestamp.fromDate(data.quiz.startAt) : null,
      endAt: data.quiz.endAt ? Timestamp.fromDate(data.quiz.endAt) : null,
      timeLimitMinutes: Math.max(0, Math.min(1440, Number(data.quiz.timeLimitMinutes) || 0)),
      attemptLimitPerEmail: normalizeAttemptLimitPerEmail(data.quiz.attemptLimitPerEmail),
      shuffleQuestions: Boolean(data.quiz.shuffleQuestions),
      shuffleOptions: Boolean(data.quiz.shuffleOptions),
      showScoreImmediately: Boolean(data.quiz.showScoreImmediately),
      showAnswersAfterSubmit: Boolean(data.quiz.showAnswersAfterSubmit),
      showLeaderboard: Boolean(data.quiz.showLeaderboard),
      anonymizeLeaderboard: Boolean(data.quiz.anonymizeLeaderboard),
      privacyNotice: (data.quiz.privacyNotice ?? DEFAULT_PRIVACY_NOTICE).slice(0, 1000),
      quizRules: (data.quiz.quizRules ?? '').slice(0, MAX_QUIZ_RULES_LENGTH),
      showQuizRules: Boolean(data.quiz.showQuizRules),
      showOrganisers: Boolean(data.quiz.showOrganisers),
      whatsappGroupUrl: sanitizeHttpsUrl(data.quiz.whatsappGroupUrl),
      organisers: sanitizeOrganisers(data.quiz.organisers),
      passPercent: Math.max(0, Math.min(100, Number(data.quiz.passPercent) || 0)),
      accessCodeHash: '',
      theme: buildSanitizedTheme(data.quiz.theme),
      certificateEnabled: Boolean(data.quiz.certificateEnabled),
      certificateRule: data.quiz.certificateRule === 'everyone' ? 'everyone' : 'passed',
      certificateDesign: sanitizeCertificateDesign(data.quiz.certificateDesign),
      certificateTemplateUrl: sanitizeImageField(data.quiz.certificateTemplateUrl),
      certificateNamePos: sanitizeCertificateNamePos(data.quiz.certificateNamePos),
      certificateElements: sanitizeCertificateElements(data.quiz.certificateElements),
      certificateTypes: sanitizeCertificateTypes(data.quiz.certificateTypes),
      certificatesReleased:
        data.quiz.certificatesReleased === undefined
          ? true
          : Boolean(data.quiz.certificatesReleased),
      slug: '',
      slugCustomized: false,
      status: 'draft',
      tabSwitchTracking: Boolean(data.quiz.tabSwitchTracking),
      responseCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const clonedQuestions: EditableQuestion[] = data.questions.map((q) => {
      const newQId = generateId('q');
      const newOpts = q.options.map((o) => ({
        ...o,
        id: generateId('opt'),
      }));
      return {
        ...q,
        id: newQId,
        options: newOpts,
        publicOptions: newOpts.map(({ id, text, position }) => ({ id, text, position })),
      };
    });

    const clonedFields: FormFieldDoc[] = data.formFields.map((f) => ({
      ...f,
      id: generateId('ff'),
    }));

    const clonedFeedbackQuestions: FeedbackQuestionDoc[] = data.feedbackQuestions.map((fq) => ({
      ...fq,
      id: generateId('fbq'),
    }));

    await saveQuizDraft(
      newQuizId,
      {
        title: copyTitle,
        description: data.quiz.description,
        welcomeMessage: data.quiz.welcomeMessage,
        thankYouMessage: data.quiz.thankYouMessage,
        resultMessage: data.quiz.resultMessage,
        startAt: data.quiz.startAt,
        endAt: data.quiz.endAt,
        timeLimitMinutes: data.quiz.timeLimitMinutes,
        attemptLimitPerEmail: normalizeAttemptLimitPerEmail(data.quiz.attemptLimitPerEmail),
        shuffleQuestions: data.quiz.shuffleQuestions,
        shuffleOptions: data.quiz.shuffleOptions,
        showScoreImmediately: data.quiz.showScoreImmediately,
        showAnswersAfterSubmit: data.quiz.showAnswersAfterSubmit,
        showLeaderboard: Boolean(data.quiz.showLeaderboard),
        anonymizeLeaderboard: Boolean(data.quiz.anonymizeLeaderboard),
        privacyNotice: data.quiz.privacyNotice ?? DEFAULT_PRIVACY_NOTICE,
        quizRules: data.quiz.quizRules ?? '',
        showQuizRules: Boolean(data.quiz.showQuizRules),
        showOrganisers: Boolean(data.quiz.showOrganisers),
        whatsappGroupUrl: sanitizeHttpsUrl(data.quiz.whatsappGroupUrl),
        organisers: sanitizeOrganisers(data.quiz.organisers),
        passPercent: data.quiz.passPercent,
        accessCodeHash: '',
        theme: data.quiz.theme,
        feedbackConfig: data.quiz.feedbackConfig,
        certificateEnabled: Boolean(data.quiz.certificateEnabled),
        certificateRule: data.quiz.certificateRule === 'everyone' ? 'everyone' : 'passed',
        certificateDesign: sanitizeCertificateDesign(data.quiz.certificateDesign),
        certificateTemplateUrl: sanitizeImageField(data.quiz.certificateTemplateUrl),
        certificateNamePos: sanitizeCertificateNamePos(data.quiz.certificateNamePos),
        certificateElements: sanitizeCertificateElements(data.quiz.certificateElements),
        certificateTypes: sanitizeCertificateTypes(data.quiz.certificateTypes),
        certificatesReleased:
          data.quiz.certificatesReleased === undefined
            ? true
            : Boolean(data.quiz.certificatesReleased),
        tabSwitchTracking: data.quiz.tabSwitchTracking,
      },
      clonedQuestions,
      clonedFields,
      {
        ownerId,
        status: 'draft',
        currentSlug: '',
        slugCustomized: false,
      },
      clonedFeedbackQuestions
    );

    return newQuizId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function logAuditEvent(
  ownerId: string,
  action: 'export_csv' | 'export_xlsx' | 'delete_response' | 'delete_quiz',
  quizId: string,
  targetId: string,
  details: string
): Promise<void> {
  const logId = generateId('log');
  const path = `audit_log/${logId}`;
  try {
    await setDoc(doc(db, 'audit_log', logId), {
      ownerId,
      action,
      quizId: quizId.slice(0, 128),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteQuizCompletely(quiz: QuizDoc, ownerId: string): Promise<void> {
  const path = `quizzes/${quiz.id}`;
  try {
    const [qSnap, optSnap, akSnap, ffSnap, fbFormSnap, fbSnap, respSnap, lockSnap, ownerSlugsSnap] =
      await Promise.all([
        getDocs(collection(db, 'quizzes', quiz.id, 'questions')),
        getDocs(collection(db, 'quizzes', quiz.id, 'options')),
        getDocs(collection(db, 'quizzes', quiz.id, 'answerKeys')),
        getDocs(collection(db, 'quizzes', quiz.id, 'formFields')),
        getDocs(collection(db, 'quizzes', quiz.id, 'feedbackForm')),
        getDocs(collection(db, 'quizzes', quiz.id, 'feedback')),
        getDocs(collection(db, 'quizzes', quiz.id, 'responses')),
        getDocs(collection(db, 'quizzes', quiz.id, 'attemptLocks')),
        getDocs(query(collection(db, 'slugs'), where('ownerId', '==', ownerId))),
      ]);

    const deleteRefs = [
      ...qSnap.docs.map((d) => d.ref),
      ...optSnap.docs.map((d) => d.ref),
      ...akSnap.docs.map((d) => d.ref),
      ...ffSnap.docs.map((d) => d.ref),
      ...fbFormSnap.docs.map((d) => d.ref),
      ...fbSnap.docs.map((d) => d.ref),
      ...lockSnap.docs.map((d) => d.ref),
      ...ownerSlugsSnap.docs
        .filter((d) => d.data().quizId === quiz.id)
        .map((d) => d.ref),
    ];

    for (const respDoc of respSnap.docs) {
      const ansSnap = await getDocs(
        collection(db, 'quizzes', quiz.id, 'responses', respDoc.id, 'answers')
      );
      for (const a of ansSnap.docs) {
        deleteRefs.push(a.ref);
      }
      deleteRefs.push(respDoc.ref);
    }

    for (let i = 0; i < deleteRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of deleteRefs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    if (quiz.slug) {
      await deleteDoc(doc(db, 'slugs', quiz.slug)).catch(() => undefined);
    }

    await deleteDoc(doc(db, 'quizzes', quiz.id));
    await logAuditEvent(ownerId, 'delete_quiz', quiz.id, quiz.id, `Deleted quiz "${quiz.title}"`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeQuizResponses(
  quizId: string,
  onData: (responses: QuizResponseDoc[]) => void
): Unsubscribe {
  const path = `quizzes/${quizId}/responses`;
  const q = query(collection(db, 'quizzes', quizId, 'responses'), orderBy('submittedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: QuizResponseDoc[] = snap.docs.map((d) => {
        const data = d.data();
        const dev = (data.deviceInfo as Record<string, unknown>) || {};
        return {
          id: d.id,
          respondentDetails: (data.respondentDetails as Record<string, string>) || {},
          email: String(data.email || ''),
          score: Number(data.score ?? 0),
          totalPoints: Number(data.totalPoints ?? 0),
          percentage: Number(data.percentage ?? 0),
          passed: Boolean(data.passed),
          rank: Number(data.rank ?? 1),
          startedAt: toDate(data.startedAt),
          submittedAt: toDate(data.submittedAt),
          durationSeconds: Number(data.durationSeconds ?? 0),
          attemptNumber: Number(data.attemptNumber ?? 1),
          sessionId: String(data.sessionId || d.id),
          tabSwitchCount: Number(data.tabSwitchCount ?? 0),
          deviceInfo: {
            browser: String(dev.browser || 'Unknown'),
            os: String(dev.os || 'Unknown'),
            userAgent: String(dev.userAgent || ''),
          },
          graded: data.graded !== false,
          certificateTypeId:
            typeof data.certificateTypeId === 'string' ? data.certificateTypeId : '',
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function getAllResponseAnswers(
  quizId: string,
  responseIds: string[]
): Promise<Record<string, Record<string, ResponseAnswerDoc>>> {
  const result: Record<string, Record<string, ResponseAnswerDoc>> = {};
  await Promise.all(
    responseIds.map(async (respId) => {
      const path = `quizzes/${quizId}/responses/${respId}/answers`;
      try {
        const snap = await getDocs(
          collection(db, 'quizzes', quizId, 'responses', respId, 'answers')
        );
        const map: Record<string, ResponseAnswerDoc> = {};
        for (const d of snap.docs) {
          const data = d.data();
          map[d.id] = {
            questionId: d.id,
            selectedOptionIds: Array.isArray(data.selectedOptionIds)
              ? data.selectedOptionIds.map(String)
              : [],
            text: String(data.text || ''),
            isCorrect: Boolean(data.isCorrect),
            pointsAwarded: Number(data.pointsAwarded ?? 0),
          };
        }
        result[respId] = map;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    })
  );
  return result;
}

export async function getResponseDetail(
  quizId: string,
  responseId: string
): Promise<{
  quiz: QuizDoc;
  response: QuizResponseDoc;
  answers: Record<string, ResponseAnswerDoc>;
  questions: QuestionDoc[];
  answerKeys: Record<string, AnswerKeyDoc>;
  formFields: FormFieldDoc[];
} | null> {
  const path = `quizzes/${quizId}/responses/${responseId}`;
  try {
    const [quizSnap, respSnap] = await Promise.all([
      getDoc(doc(db, 'quizzes', quizId)),
      getDoc(doc(db, 'quizzes', quizId, 'responses', responseId)),
    ]);
    if (!quizSnap.exists() || !respSnap.exists()) return null;

    const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());
    const rData = respSnap.data();
    const dev = (rData.deviceInfo as Record<string, unknown>) || {};
    const response: QuizResponseDoc = {
      id: respSnap.id,
      respondentDetails: (rData.respondentDetails as Record<string, string>) || {},
      email: String(rData.email || ''),
      score: Number(rData.score ?? 0),
      totalPoints: Number(rData.totalPoints ?? 0),
      percentage: Number(rData.percentage ?? 0),
      passed: Boolean(rData.passed),
      rank: Number(rData.rank ?? 1),
      startedAt: toDate(rData.startedAt),
      submittedAt: toDate(rData.submittedAt),
      durationSeconds: Number(rData.durationSeconds ?? 0),
      attemptNumber: Number(rData.attemptNumber ?? 1),
      sessionId: String(rData.sessionId || respSnap.id),
      tabSwitchCount: Number(rData.tabSwitchCount ?? 0),
      deviceInfo: {
        browser: String(dev.browser || 'Unknown'),
        os: String(dev.os || 'Unknown'),
        userAgent: String(dev.userAgent || ''),
      },
      graded: rData.graded !== false,
      certificateTypeId:
        typeof rData.certificateTypeId === 'string' ? rData.certificateTypeId : '',
    };

    const [ansSnap, qSnap, akSnap, ffSnap] = await Promise.all([
      getDocs(collection(db, 'quizzes', quizId, 'responses', responseId, 'answers')),
      getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
      getDocs(collection(db, 'quizzes', quizId, 'answerKeys')),
      getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
    ]);

    const answers: Record<string, ResponseAnswerDoc> = {};
    for (const d of ansSnap.docs) {
      const data = d.data();
      answers[d.id] = {
        questionId: d.id,
        selectedOptionIds: Array.isArray(data.selectedOptionIds)
          ? data.selectedOptionIds.map(String)
          : [],
        text: String(data.text || ''),
        isCorrect: Boolean(data.isCorrect),
        pointsAwarded: Number(data.pointsAwarded ?? 0),
      };
    }

    const questions: QuestionDoc[] = qSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        text: String(data.text || ''),
        type: data.type,
        points: Number(data.points ?? 0),
        negativePoints: Number(data.negativePoints ?? 0),
        timeLimitSeconds: Number(data.timeLimitSeconds ?? 0),
        imageUrl: String(data.imageUrl || ''),
        position: Number(data.position ?? 0),
        publicOptions: (data.publicOptions as QuestionDoc['publicOptions']) || [],
      };
    });

    const answerKeys: Record<string, AnswerKeyDoc> = {};
    for (const d of akSnap.docs) {
      const data = d.data();
      answerKeys[d.id] = {
        id: d.id,
        type: data.type,
        correctOptionIds: Array.isArray(data.correctOptionIds)
          ? data.correctOptionIds.map(String)
          : [],
        correctText: String(data.correctText || ''),
      };
    }

    const formFields: FormFieldDoc[] = ffSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        key: String(data.key || d.id),
        label: String(data.label || ''),
        type: data.type,
        required: Boolean(data.required),
        enabled: Boolean(data.enabled),
        position: Number(data.position ?? 0),
        options: Array.isArray(data.options) ? data.options.map(String) : [],
        isDefault: Boolean(data.isDefault),
      };
    });

    return { quiz, response, answers, questions, answerKeys, formFields };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteSingleResponse(
  quiz: QuizDoc,
  responseId: string,
  ownerId: string
): Promise<void> {
  const path = `quizzes/${quiz.id}/responses/${responseId}`;
  try {
    const respRef = doc(db, 'quizzes', quiz.id, 'responses', responseId);
    const [respSnap, ansSnap] = await Promise.all([
      getDoc(respRef),
      getDocs(collection(db, 'quizzes', quiz.id, 'responses', responseId, 'answers')),
    ]);
    const deletedEmail = respSnap.exists()
      ? String(respSnap.data().email || '').trim().toLowerCase()
      : '';

    const batch = writeBatch(db);
    for (const a of ansSnap.docs) {
      batch.delete(a.ref);
    }
    batch.delete(respRef);
    await batch.commit();

    await deleteDoc(doc(db, 'quizzes', quiz.id, 'feedback', responseId)).catch(() => undefined);

    if (deletedEmail) {
      const remainingSameEmail = await getDocs(
        query(collection(db, 'quizzes', quiz.id, 'responses'), where('email', '==', deletedEmail))
      );
      if (remainingSameEmail.empty) {
        const emailHash = await sha256Hex(`${quiz.id}:${deletedEmail}`);
        await deleteDoc(doc(db, 'quizzes', quiz.id, 'attemptLocks', emailHash)).catch(
          () => undefined
        );
      }
    }

    const remainingResponses = await getDocs(collection(db, 'quizzes', quiz.id, 'responses'));
    await updateDoc(doc(db, 'quizzes', quiz.id), {
      responseCount: remainingResponses.size,
      updatedAt: serverTimestamp(),
    });

    await logAuditEvent(
      ownerId,
      'delete_response',
      quiz.id,
      responseId,
      `Deleted response ${responseId}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAllResponsesForEmail(
  quiz: QuizDoc,
  email: string,
  ownerId: string
): Promise<string[]> {
  const normalized = email.trim().toLowerCase();
  const path = `quizzes/${quiz.id}/responses`;
  if (!normalized) return [];

  try {
    const allRespSnap = await getDocs(collection(db, 'quizzes', quiz.id, 'responses'));
    const matchingDocs = allRespSnap.docs.filter((d) => {
      const data = d.data();
      const docEmail = String(data.email || '').trim().toLowerCase();
      return docEmail === normalized;
    });

    if (matchingDocs.length === 0) {
      return [];
    }

    const deleteRefs: Array<ReturnType<typeof doc>> = [];
    const deletedIds: string[] = [];

    for (const respDoc of matchingDocs) {
      deletedIds.push(respDoc.id);
      const ansSnap = await getDocs(
        collection(db, 'quizzes', quiz.id, 'responses', respDoc.id, 'answers')
      );
      for (const a of ansSnap.docs) {
        deleteRefs.push(a.ref);
      }
      deleteRefs.push(respDoc.ref);
    }

    for (let i = 0; i < deleteRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of deleteRefs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await Promise.all(
      deletedIds.map((respId) =>
        deleteDoc(doc(db, 'quizzes', quiz.id, 'feedback', respId)).catch(() => undefined)
      )
    );

    const emailHash = await sha256Hex(`${quiz.id}:${normalized}`);
    await deleteDoc(doc(db, 'quizzes', quiz.id, 'attemptLocks', emailHash)).catch(() => undefined);

    const remainingCount = Math.max(0, allRespSnap.size - matchingDocs.length);
    await updateDoc(doc(db, 'quizzes', quiz.id), {
      responseCount: remainingCount,
      updatedAt: serverTimestamp(),
    });

    await logAuditEvent(
      ownerId,
      'delete_response',
      quiz.id,
      deletedIds[0],
      `Deleted ${deletedIds.length} response(s) and user data for ${normalized}`
    );

    return deletedIds;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getPublicQuizBySlug(slug: string): Promise<{
  quiz: QuizDoc;
  questions: QuestionDoc[];
  formFields: FormFieldDoc[];
  feedbackQuestions: FeedbackQuestionDoc[];
  redirectToSlug?: string;
} | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!validateCustomSlug(cleanSlug).valid) {
    return null;
  }
  const slugPath = `slugs/${cleanSlug}`;
  try {
    const slugSnap = await getDoc(doc(db, 'slugs', cleanSlug));
    if (!slugSnap.exists()) return null;
    const slugData = slugSnap.data();
    const quizId = String(slugData.quizId || '');
    if (!quizId) return null;

    const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
    if (!quizSnap.exists()) return null;
    const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());

    if (quiz.status === 'draft') {
      return null;
    }

    // Redirect legacy/old slugs to the quiz's current active slug
    const canonicalSlug = quiz.slug || String(slugData.targetSlug || '');
    if (slugData.isRedirect || (canonicalSlug && canonicalSlug !== cleanSlug)) {
      if (canonicalSlug && canonicalSlug !== cleanSlug) {
        return {
          quiz,
          questions: [],
          formFields: [],
          feedbackQuestions: [],
          redirectToSlug: canonicalSlug,
        };
      }
    }

    if (quiz.status !== 'published') {
      return { quiz, questions: [], formFields: [], feedbackQuestions: [] };
    }

    const [qSnap, ffSnap, fbSnap] = await Promise.all([
      getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
      getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
      quiz.feedbackConfig?.enabled
        ? getDocs(query(collection(db, 'quizzes', quizId, 'feedbackForm'), orderBy('position', 'asc')))
        : Promise.resolve(null),
    ]);

    const questions: QuestionDoc[] = qSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        text: String(data.text || ''),
        type: data.type,
        points: Number(data.points ?? 0),
        negativePoints: Number(data.negativePoints ?? 0),
        timeLimitSeconds: Number(data.timeLimitSeconds ?? 0),
        imageUrl: String(data.imageUrl || ''),
        position: Number(data.position ?? 0),
        publicOptions: (data.publicOptions as QuestionDoc['publicOptions']) || [],
      };
    });

    const formFields: FormFieldDoc[] = ffSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          key: String(data.key || d.id),
          label: String(data.label || ''),
          type: data.type,
          required: Boolean(data.required),
          enabled: Boolean(data.enabled),
          position: Number(data.position ?? 0),
          options: Array.isArray(data.options) ? data.options.map(String) : [],
          isDefault: Boolean(data.isDefault),
        };
      })
      .filter((f) => f.enabled);

    const validFeedbackTypes: FeedbackQuestionType[] = ['rating', 'short', 'long', 'yesno', 'choice'];
    const feedbackQuestions: FeedbackQuestionDoc[] = fbSnap
      ? fbSnap.docs.map((d) => {
          const data = d.data();
          const qType = validFeedbackTypes.includes(String(data.type) as FeedbackQuestionType)
            ? (String(data.type) as FeedbackQuestionType)
            : 'short';
          return {
            id: d.id,
            text: String(data.text || ''),
            type: qType,
            required: Boolean(data.required),
            position: Number(data.position ?? 0),
            options: Array.isArray(data.options) ? data.options.map(String) : [],
          };
        })
      : [];

    return { quiz, questions, formFields, feedbackQuestions };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, slugPath);
  }
}

export async function getOwnerPreviewQuiz(quizId: string): Promise<{
  quiz: QuizDoc;
  questions: EditableQuestion[];
  formFields: FormFieldDoc[];
  feedbackQuestions: FeedbackQuestionDoc[];
} | null> {
  const data = await getQuizBuilderData(quizId);
  if (!data) return null;
  return {
    quiz: data.quiz,
    questions: data.questions,
    formFields: data.formFields.filter((f) => f.enabled),
    feedbackQuestions: data.feedbackQuestions,
  };
}

export async function submitQuizFeedback(params: {
  quizId: string;
  responseId: string;
  answers: Record<string, string | number>;
}): Promise<void> {
  const { quizId, responseId, answers } = params;
  const path = `quizzes/${quizId}/feedback/${responseId}`;
  const cleanAnswers: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(answers)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      cleanAnswers[k] = v;
    } else if (typeof v === 'string' && v.trim()) {
      cleanAnswers[k] = v.trim().slice(0, 2000);
    }
  }

  try {
    await setDoc(doc(db, 'quizzes', quizId, 'feedback', responseId), {
      responseId,
      answers: cleanAnswers,
      submittedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error('Feedback has already been submitted for this response or the quiz is closed.');
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeQuizFeedback(
  quizId: string,
  onData: (submissions: FeedbackSubmissionDoc[]) => void
): Unsubscribe {
  const path = `quizzes/${quizId}/feedback`;
  const q = query(collection(db, 'quizzes', quizId, 'feedback'), orderBy('submittedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: FeedbackSubmissionDoc[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          responseId: String(data.responseId || d.id),
          answers: (data.answers as Record<string, string | number>) || {},
          submittedAt: toDate(data.submittedAt),
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

function mapResponseDoc(id: string, data: Record<string, unknown>): QuizResponseDoc {
  const dev = (data.deviceInfo as Record<string, unknown>) || {};
  return {
    id,
    respondentDetails: (data.respondentDetails as Record<string, string>) || {},
    email: String(data.email || ''),
    score: Number(data.score ?? 0),
    totalPoints: Number(data.totalPoints ?? 0),
    percentage: Number(data.percentage ?? 0),
    passed: Boolean(data.passed),
    rank: Number(data.rank ?? 1),
    startedAt: toDate(data.startedAt),
    submittedAt: toDate(data.submittedAt),
    durationSeconds: Number(data.durationSeconds ?? 0),
    attemptNumber: Number(data.attemptNumber ?? 1),
    sessionId: String(data.sessionId || id),
    tabSwitchCount: Number(data.tabSwitchCount ?? 0),
    deviceInfo: {
      browser: String(dev.browser || 'Unknown'),
      os: String(dev.os || 'Unknown'),
      userAgent: String(dev.userAgent || ''),
    },
    graded: data.graded !== false,
    certificateTypeId:
      typeof data.certificateTypeId === 'string' ? data.certificateTypeId : '',
  };
}

export async function getStudentResponsesByEmail(
  quizId: string,
  email: string
): Promise<QuizResponseDoc[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !isValidEmail(normalized)) return [];
  const path = `quizzes/${quizId}/responses`;
  try {
    const q = query(
      collection(db, 'quizzes', quizId, 'responses'),
      where('email', '==', normalized)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapResponseDoc(d.id, d.data()))
      .sort((a, b) => {
        const timeDiff = a.submittedAt.getTime() - b.submittedAt.getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.attemptNumber - b.attemptNumber;
      });
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (
      code === 'permission-denied' ||
      msg.toLowerCase().includes('permission') ||
      msg.toLowerCase().includes('insufficient')
    ) {
      throw new Error(`Missing or insufficient permissions for path: ${path}`);
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function checkEmailAttemptLocked(quizId: string, email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !isValidEmail(normalized)) return false;
  const emailHash = await sha256Hex(`${quizId}:${normalized}`);
  const snap = await getDoc(doc(db, 'quizzes', quizId, 'attemptLocks', emailHash));
  return snap.exists();
}

export async function submitQuizInApp(payload: {
  quizId: string;
  accessCode?: string;
  sessionId: string;
  startedAtMs: number;
  tabSwitchCount: number;
  deviceInfo: { browser: string; os: string; userAgent: string };
  respondentDetails: Record<string, string>;
  answers: Record<string, StudentAnswerDraft>;
}): Promise<SubmissionResult> {
  const { quizId, accessCode, sessionId, startedAtMs, tabSwitchCount, deviceInfo, respondentDetails, answers } =
    payload;

  const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
  if (!quizSnap.exists()) {
    throw new Error('Quiz not found.');
  }
  const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());
  const now = new Date();

  if (quiz.status === 'paused') {
    throw new Error('This quiz is temporarily paused by the organizer.');
  }
  if (quiz.status === 'closed') {
    throw new Error('This quiz is closed and no longer accepting responses.');
  }
  if (quiz.status !== 'published') {
    throw new Error('This quiz is not currently accepting responses.');
  }
  if (quiz.startAt && now < quiz.startAt) {
    throw new Error('This quiz has not opened yet.');
  }
  if (quiz.endAt && now > quiz.endAt) {
    throw new Error('This quiz has ended and is no longer accepting responses.');
  }

  if (quiz.accessCodeHash) {
    const providedHash = await sha256Hex(`${quizId}:${(accessCode || '').trim()}`);
    if (providedHash !== quiz.accessCodeHash) {
      throw new Error('Invalid access code.');
    }
  }

  const rawElapsedSeconds = Math.max(0, Math.round((Date.now() - startedAtMs) / 1000));
  if (quiz.timeLimitMinutes > 0 && rawElapsedSeconds > quiz.timeLimitMinutes * 60 + 45) {
    throw new Error('Quiz time limit exceeded.');
  }
  const durationSeconds = Math.min(
    86400,
    quiz.timeLimitMinutes > 0
      ? Math.min(rawElapsedSeconds, quiz.timeLimitMinutes * 60)
      : rawElapsedSeconds
  );

  const [ffSnap, qSnap] = await Promise.all([
    getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
    getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
  ]);

  const sanitizedDetails: Record<string, string> = {};
  let emailValue = '';

  for (const fieldDoc of ffSnap.docs) {
    const field = fieldDoc.data();
    if (!field.enabled) continue;
    const key = String(field.key || fieldDoc.id);
    const label = String(field.label || 'Field');
    const type = String(field.type || 'text');
    const rawVal = respondentDetails[key];
    const strVal = typeof rawVal === 'string' ? rawVal.trim().slice(0, 500) : '';

    if ((field.required || type === 'email') && !strVal) {
      throw new Error(`Missing required field: ${label}`);
    }

    if (type === 'email') {
      const normalized = strVal.toLowerCase();
      if (!isValidEmail(normalized)) {
        throw new Error(`Invalid email address in ${label}.`);
      }
      emailValue = normalized;
      sanitizedDetails[key] = normalized;
    } else if (type === 'phone') {
      if (strVal && !isValidPhone(strVal)) {
        throw new Error(`Invalid phone number in ${label}.`);
      }
      sanitizedDetails[key] = strVal;
    } else {
      sanitizedDetails[key] = strVal;
    }
  }

  if (!emailValue) {
    const fallbackEmail =
      typeof respondentDetails.email === 'string'
        ? respondentDetails.email.trim().toLowerCase()
        : '';
    if (!isValidEmail(fallbackEmail)) {
      throw new Error('A valid email address is required.');
    }
    emailValue = fallbackEmail;
    sanitizedDetails.email = fallbackEmail;
  }

  const rawAttemptLimit = quizSnap.data().attemptLimitPerEmail;
  const isLegacyBooleanSingleAttempt = rawAttemptLimit === true;
  const maxAttempts = normalizeAttemptLimitPerEmail(rawAttemptLimit);
  const existingResponses = await getStudentResponsesByEmail(quizId, emailValue);
  const attemptsUsed = existingResponses.length;

  if (maxAttempts > 0 && attemptsUsed >= maxAttempts) {
    throw new Error('You have already completed this quiz.');
  }

  let emailHash = '';
  if (isLegacyBooleanSingleAttempt) {
    emailHash = await sha256Hex(`${quizId}:${emailValue}`);
    const lockSnap = await getDoc(doc(db, 'quizzes', quizId, 'attemptLocks', emailHash));
    if (lockSnap.exists()) {
      throw new Error('You have already completed this quiz.');
    }
  }

  const nextAttemptNumber = attemptsUsed + 1;

  const questions: QuestionDoc[] = qSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      text: String(data.text || ''),
      type: data.type,
      points: Number(data.points ?? 0),
      negativePoints: Number(data.negativePoints ?? 0),
      timeLimitSeconds: Number(data.timeLimitSeconds ?? 0),
      imageUrl: String(data.imageUrl || ''),
      position: Number(data.position ?? 0),
      publicOptions: (data.publicOptions as QuestionDoc['publicOptions']) || [],
    };
  });

  const totalPoints = questions.reduce((sum, q) => sum + Math.max(0, q.points), 0);
  const cleanDeviceInfo = {
    browser: (deviceInfo?.browser || 'Unknown').slice(0, 80),
    os: (deviceInfo?.os || 'Unknown').slice(0, 80),
    userAgent: (deviceInfo?.userAgent || '').slice(0, 300),
  };

  const responseRef = doc(db, 'quizzes', quizId, 'responses', sessionId);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  ops.push((b) =>
    b.set(responseRef, {
      respondentDetails: sanitizedDetails,
      email: emailValue,
      score: 0,
      totalPoints,
      percentage: 0,
      passed: false,
      rank: 0,
      graded: false,
      startedAt: Timestamp.fromMillis(startedAtMs),
      submittedAt: serverTimestamp(),
      durationSeconds,
      attemptNumber: nextAttemptNumber,
      sessionId,
      tabSwitchCount: Math.max(0, Math.min(9999, Math.floor(Number(tabSwitchCount) || 0))),
      deviceInfo: cleanDeviceInfo,
    })
  );

  if (isLegacyBooleanSingleAttempt && emailHash) {
    ops.push((b) =>
      b.set(doc(db, 'quizzes', quizId, 'attemptLocks', emailHash), {
        createdAt: serverTimestamp(),
      })
    );
  }

  for (const q of questions) {
    const draft = answers[q.id];
    const validOptionIds = new Set(q.publicOptions.map((o) => o.id));
    const selectedOptionIds = Array.isArray(draft?.selectedOptionIds)
      ? Array.from(
          new Set(
            draft.selectedOptionIds.filter(
              (id): id is string => typeof id === 'string' && validOptionIds.has(id)
            )
          )
        )
      : [];
    const text = typeof draft?.text === 'string' ? draft.text.slice(0, 2000) : '';

    ops.push((b) =>
      b.set(doc(db, 'quizzes', quizId, 'responses', sessionId, 'answers', q.id), {
        selectedOptionIds,
        text,
        isCorrect: false,
        pointsAwarded: 0,
      })
    );
  }

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error(
        'This quiz is no longer accepting submissions (it may have been paused, closed, or already submitted).'
      );
    }
    throw err;
  }

  return {
    responseId: sessionId,
    thankYouMessage: quiz.thankYouMessage || 'Thank you for completing this assessment.',
    resultMessage: quiz.resultMessage || '',
    showScoreImmediately: false,
    showAnswersAfterSubmit: false,
    pendingGrading: true,
  };
}

const inFlightGrading = new Map<string, Promise<boolean>>();

export async function gradePendingResponsesForQuiz(quizId: string): Promise<boolean> {
  const existing = inFlightGrading.get(quizId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const [quizSnap, qSnap, akSnap, respSnap, ffSnap] = await Promise.all([
        getDoc(doc(db, 'quizzes', quizId)),
        getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
        getDocs(collection(db, 'quizzes', quizId, 'answerKeys')),
        getDocs(query(collection(db, 'quizzes', quizId, 'responses'), orderBy('submittedAt', 'asc'))),
        getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
      ]);

      if (!quizSnap.exists()) return false;
      const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());

      const ungradedDocs = respSnap.docs.filter((d) => d.data().graded === false);
      const countMismatch = quiz.responseCount !== respSnap.size;
      if (ungradedDocs.length === 0 && !countMismatch) {
        return false;
      }

      const formFields: FormFieldDoc[] = ffSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          key: String(data.key || d.id),
          label: String(data.label || ''),
          type: data.type,
          required: Boolean(data.required),
          enabled: Boolean(data.enabled),
          position: Number(data.position ?? 0),
          options: Array.isArray(data.options) ? data.options.map(String) : [],
          isDefault: Boolean(data.isDefault),
        };
      });

      const questions = qSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          type: String(data.type || 'single'),
          points: Math.max(0, Number(data.points ?? 0)),
          negativePoints: Math.max(0, Number(data.negativePoints ?? 0)),
        };
      });

      const akMap = new Map<string, AnswerKeyDoc>();
      for (const d of akSnap.docs) {
        const data = d.data();
        akMap.set(d.id, {
          id: d.id,
          type: data.type,
          correctOptionIds: Array.isArray(data.correctOptionIds)
            ? data.correctOptionIds.map(String)
            : [],
          correctText: String(data.correctText || ''),
        });
      }

      const emailCounts = new Map<string, number>();
      const computedByRespId = new Map<
        string,
        { score: number; totalPoints: number; percentage: number; passed: boolean; attemptNumber: number; needsGradeUpdate: boolean }
      >();

      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      for (const rDoc of respSnap.docs) {
        const rData = rDoc.data();
        const email = String(rData.email || '').trim().toLowerCase();
        const attemptNumber = (emailCounts.get(email) || 0) + 1;
        emailCounts.set(email, attemptNumber);

        if (rData.graded !== false) {
          computedByRespId.set(rDoc.id, {
            score: Number(rData.score ?? 0),
            totalPoints: Number(rData.totalPoints ?? 0),
            percentage: Number(rData.percentage ?? 0),
            passed: Boolean(rData.passed),
            attemptNumber: Number(rData.attemptNumber ?? attemptNumber),
            needsGradeUpdate: false,
          });
          continue;
        }

        const ansSnap = await getDocs(
          collection(db, 'quizzes', quizId, 'responses', rDoc.id, 'answers')
        );
        const ansMap = new Map<string, { selectedOptionIds: string[]; text: string }>();
        for (const aDoc of ansSnap.docs) {
          const aData = aDoc.data();
          ansMap.set(aDoc.id, {
            selectedOptionIds: Array.isArray(aData.selectedOptionIds)
              ? aData.selectedOptionIds.map(String)
              : [],
            text: String(aData.text || ''),
          });
        }

        let totalPoints = 0;
        let rawScore = 0;

        for (const q of questions) {
          totalPoints += q.points;
          const submitted = ansMap.get(q.id) || { selectedOptionIds: [], text: '' };
          const ak = akMap.get(q.id);

          let isCorrect = false;
          let wasAnswered = false;

          if (ak) {
            if (q.type === 'short') {
              const sub = submitted.text.trim().toLowerCase();
              const exp = ak.correctText.trim().toLowerCase();
              wasAnswered = sub.length > 0;
              isCorrect = wasAnswered && exp.length > 0 && sub === exp;
            } else if (q.type === 'multiple') {
              wasAnswered = submitted.selectedOptionIds.length > 0;
              const expSet = new Set(ak.correctOptionIds);
              isCorrect =
                wasAnswered &&
                expSet.size > 0 &&
                submitted.selectedOptionIds.length === expSet.size &&
                submitted.selectedOptionIds.every((id) => expSet.has(id));
            } else {
              wasAnswered = submitted.selectedOptionIds.length > 0;
              isCorrect =
                submitted.selectedOptionIds.length === 1 &&
                ak.correctOptionIds.includes(submitted.selectedOptionIds[0]);
            }
          }

          let pointsAwarded = 0;
          if (isCorrect) pointsAwarded = q.points;
          else if (wasAnswered && q.negativePoints > 0) pointsAwarded = -q.negativePoints;

          rawScore += pointsAwarded;

          if (ansMap.has(q.id)) {
            ops.push((b) =>
              b.update(doc(db, 'quizzes', quizId, 'responses', rDoc.id, 'answers', q.id), {
                isCorrect,
                pointsAwarded,
              })
            );
          }
        }

        const roundedScore = Math.max(-100000, Math.min(100000, Math.round(rawScore * 100) / 100));
        const percentage =
          totalPoints > 0
            ? Math.max(0, Math.min(100, Math.round((roundedScore / totalPoints) * 10000) / 100))
            : 0;
        const passed = percentage >= quiz.passPercent;

        computedByRespId.set(rDoc.id, {
          score: roundedScore,
          totalPoints,
          percentage,
          passed,
          attemptNumber,
          needsGradeUpdate: true,
        });
      }

      const allScores = Array.from(computedByRespId.values()).map((v) => v.score);
      const certInputs = respSnap.docs.map((rDoc) => {
        const rData = rDoc.data();
        const comp = computedByRespId.get(rDoc.id)!;
        const rank = allScores.filter((s) => s > comp.score).length + 1;
        return {
          id: rDoc.id,
          score: comp.score,
          totalPoints: comp.totalPoints,
          percentage: comp.percentage,
          passed: comp.passed,
          rank,
          respondentDetails: (rData.respondentDetails as Record<string, string>) || {},
          email: String(rData.email || ''),
        };
      });
      const certAssignments = assignCertificateTypesToResponses(quiz, certInputs, formFields);

      for (const rDoc of respSnap.docs) {
        const comp = computedByRespId.get(rDoc.id);
        if (!comp) continue;
        const rank = allScores.filter((s) => s > comp.score).length + 1;
        const currentRank = Number(rDoc.data().rank ?? 0);
        const nextTypeId = certAssignments[rDoc.id] || '';
        const currentTypeId =
          typeof rDoc.data().certificateTypeId === 'string'
            ? rDoc.data().certificateTypeId
            : '';

        if (comp.needsGradeUpdate) {
          ops.push((b) =>
            b.update(rDoc.ref, {
              score: comp.score,
              totalPoints: comp.totalPoints,
              percentage: comp.percentage,
              passed: comp.passed,
              rank,
              graded: true,
              attemptNumber: comp.attemptNumber,
              ...(nextTypeId || currentTypeId ? { certificateTypeId: nextTypeId } : {}),
            })
          );
        } else if (currentRank !== rank || currentTypeId !== nextTypeId) {
          ops.push((b) =>
            b.update(rDoc.ref, {
              rank,
              ...(nextTypeId !== currentTypeId ? { certificateTypeId: nextTypeId } : {}),
            })
          );
        }
      }

      if (countMismatch) {
        ops.push((b) =>
          b.update(doc(db, 'quizzes', quizId), {
            responseCount: respSnap.size,
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        for (const op of ops.slice(i, i + 400)) {
          op(batch);
        }
        await batch.commit();
      }

      return ops.length > 0;
    } finally {
      inFlightGrading.delete(quizId);
    }
  })();

  inFlightGrading.set(quizId, task);
  return task;
}

export async function generateCertificatesForQuiz(quizId: string): Promise<{
  total: number;
  eligibleCount: number;
  countsByType: Record<string, number>;
}> {
  const path = `quizzes/${quizId}/responses`;
  try {
    await gradePendingResponsesForQuiz(quizId);

    const [quizSnap, ffSnap, respSnap] = await Promise.all([
      getDoc(doc(db, 'quizzes', quizId)),
      getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
      getDocs(query(collection(db, 'quizzes', quizId, 'responses'), orderBy('submittedAt', 'asc'))),
    ]);

    if (!quizSnap.exists()) {
      throw new Error('Quiz not found.');
    }

    const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());
    const formFields: FormFieldDoc[] = ffSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        key: String(data.key || d.id),
        label: String(data.label || ''),
        type: data.type,
        required: Boolean(data.required),
        enabled: Boolean(data.enabled),
        position: Number(data.position ?? 0),
        options: Array.isArray(data.options) ? data.options.map(String) : [],
        isDefault: Boolean(data.isDefault),
      };
    });

    const respItems = respSnap.docs.map((d) => {
      const data = d.data();
      return {
        ref: d.ref,
        id: d.id,
        score: Number(data.score ?? 0),
        totalPoints: Number(data.totalPoints ?? 0),
        percentage: Number(data.percentage ?? 0),
        passed: Boolean(data.passed),
        rank: Number(data.rank ?? 0),
        respondentDetails: (data.respondentDetails as Record<string, string>) || {},
        email: String(data.email || ''),
        currentTypeId:
          typeof data.certificateTypeId === 'string' ? data.certificateTypeId : '',
      };
    });

    const allScores = respItems.map((r) => r.score);
    const rankedInputs = respItems.map((r) => ({
      ...r,
      rank: allScores.filter((s) => s > r.score).length + 1,
    }));

    const assignments = assignCertificateTypesToResponses(quiz, rankedInputs, formFields);
    const countsByType: Record<string, number> = {};
    let eligibleCount = 0;
    const hasTypes = (quiz.certificateTypes || []).length > 0;

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const item of rankedInputs) {
      const nextTypeId = assignments[item.id] || '';
      if (nextTypeId) {
        countsByType[nextTypeId] = (countsByType[nextTypeId] || 0) + 1;
        eligibleCount += 1;
      } else if (
        !hasTypes &&
        quiz.certificateEnabled &&
        ((quiz.certificateRule || 'passed') === 'everyone' || item.passed)
      ) {
        eligibleCount += 1;
      }

      if (item.rank !== respItems.find((r) => r.id === item.id)?.rank || item.currentTypeId !== nextTypeId) {
        ops.push((b) =>
          b.update(item.ref, {
            rank: item.rank,
            certificateTypeId: nextTypeId,
          })
        );
      }
    }

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }

    return {
      total: respItems.length,
      eligibleCount,
      countsByType,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setQuizCertificatesReleased(
  quizId: string,
  released: boolean
): Promise<void> {
  const path = `quizzes/${quizId}`;
  try {
    await updateDoc(doc(db, 'quizzes', quizId), {
      certificatesReleased: Boolean(released),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function gradePreviewLocally(
  quiz: QuizDoc,
  questions: EditableQuestion[],
  answers: Record<string, StudentAnswerDraft>,
  startedAtMs: number
): SubmissionResult {
  let totalPoints = 0;
  let score = 0;
  const answerReview: AnswerReviewItem[] = [];

  for (const q of questions) {
    totalPoints += q.points;
    const submitted = answers[q.id] || { selectedOptionIds: [], text: '' };
    const optionMap = new Map(q.options.map((o) => [o.id, o.text]));
    const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);

    let isCorrect = false;
    let wasAnswered = false;
    let userAnswerText = '';
    let correctAnswerText = '';

    if (q.type === 'short') {
      const sub = submitted.text.trim().toLowerCase();
      const exp = q.correctText.trim().toLowerCase();
      wasAnswered = sub.length > 0;
      isCorrect = wasAnswered && sub === exp;
      userAnswerText = submitted.text.trim() || 'No answer';
      correctAnswerText = q.correctText.trim();
    } else if (q.type === 'multiple') {
      wasAnswered = submitted.selectedOptionIds.length > 0;
      const expSet = new Set(correctIds);
      isCorrect =
        wasAnswered &&
        submitted.selectedOptionIds.length === expSet.size &&
        submitted.selectedOptionIds.every((id) => expSet.has(id));
      userAnswerText =
        submitted.selectedOptionIds.map((id) => optionMap.get(id) || id).join(', ') ||
        'No answer';
      correctAnswerText = correctIds.map((id) => optionMap.get(id) || id).join(', ');
    } else {
      wasAnswered = submitted.selectedOptionIds.length > 0;
      isCorrect =
        submitted.selectedOptionIds.length === 1 &&
        correctIds.includes(submitted.selectedOptionIds[0]);
      userAnswerText =
        submitted.selectedOptionIds.map((id) => optionMap.get(id) || id).join(', ') ||
        'No answer';
      correctAnswerText = correctIds.map((id) => optionMap.get(id) || id).join(', ');
    }

    let pointsAwarded = 0;
    if (isCorrect) pointsAwarded = q.points;
    else if (wasAnswered && q.negativePoints > 0) pointsAwarded = -q.negativePoints;

    score += pointsAwarded;
    answerReview.push({
      questionId: q.id,
      questionType: q.type,
      questionText: q.text,
      userAnswerText,
      correctAnswerText,
      isCorrect,
      pointsAwarded,
      maxPoints: q.points,
    });
  }

  const roundedScore = Math.max(-100000, Math.min(100000, Math.round(score * 100) / 100));
  const percentage =
    totalPoints > 0
      ? Math.max(0, Math.min(100, Math.round((roundedScore / totalPoints) * 10000) / 100))
      : 0;
  const passed = percentage >= quiz.passPercent;
  const durationSeconds = Math.max(0, Math.round((Date.now() - startedAtMs) / 1000));

  return {
    responseId: 'preview',
    thankYouMessage: quiz.thankYouMessage || 'Thank you for completing the quiz!',
    resultMessage: quiz.resultMessage || '',
    showScoreImmediately: quiz.showScoreImmediately,
    showAnswersAfterSubmit: quiz.showAnswersAfterSubmit,
    ...(quiz.showScoreImmediately
      ? {
          score: roundedScore,
          totalPoints,
          percentage,
          passed,
          rank: 1,
          durationSeconds,
          passPercent: quiz.passPercent,
        }
      : {}),
    ...(quiz.showAnswersAfterSubmit ? { answerReview } : {}),
    isPreview: true,
  };
}
