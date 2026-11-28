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
import { httpsCallable } from 'firebase/functions';
import {
  AnswerKeyDoc,
  AnswerReviewItem,
  EditableQuestion,
  FormFieldDoc,
  QuestionDoc,
  QuizCardStyle,
  QuizDoc,
  QuizResponseDoc,
  QuizStatus,
  QuizTheme,
  ResponseAnswerDoc,
  StudentAnswerDraft,
  SubmissionResult,
} from '../types/quiz';
import { generateId } from '../utils/crypto';
import { isSafeImageSource } from '../utils/format';
import { deleteQuizStorageFolder } from '../utils/imageUpload';
import {
  buildNumberedSlug,
  slugifyTitle,
  validateCustomSlug,
} from '../utils/slug';
import {
  db,
  firestoreDatabaseId,
  functions,
  handleFirestoreError,
  OperationType,
} from './config';

export const DEFAULT_THEME: QuizTheme = {
  primary: '#1E293B',
  background: '#F8FAFC',
  textColor: '#0F172A',
  buttonTextColor: '#FFFFFF',
  logoUrl: '',
  bannerUrl: '',
  backgroundImageUrl: '',
  welcomeCoverUrl: '',
  cardStyle: 'solid',
};

function sanitizeImageField(url: string | undefined): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (!isSafeImageSource(trimmed)) return '';
  return trimmed.slice(0, 420_000);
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

function mapQuizDoc(id: string, data: Record<string, unknown>): QuizDoc {
  const themeRaw = (data.theme as Record<string, unknown>) || {};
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
    attemptLimitPerEmail: Boolean(data.attemptLimitPerEmail),
    shuffleQuestions: Boolean(data.shuffleQuestions),
    shuffleOptions: Boolean(data.shuffleOptions),
    showScoreImmediately: Boolean(data.showScoreImmediately),
    showAnswersAfterSubmit: Boolean(data.showAnswersAfterSubmit),
    passPercent: Number(data.passPercent ?? 50),
    accessCodeHash: String(data.accessCodeHash || ''),
    theme: {
      primary: String(themeRaw.primary || DEFAULT_THEME.primary),
      background: String(themeRaw.background || DEFAULT_THEME.background),
      textColor: String(themeRaw.textColor || DEFAULT_THEME.textColor),
      buttonTextColor: String(themeRaw.buttonTextColor || DEFAULT_THEME.buttonTextColor),
      logoUrl: String(themeRaw.logoUrl || ''),
      bannerUrl: String(themeRaw.bannerUrl || ''),
      backgroundImageUrl: String(themeRaw.backgroundImageUrl || ''),
      welcomeCoverUrl: String(themeRaw.welcomeCoverUrl || ''),
      cardStyle: (['glass', 'solid', 'minimal'].includes(String(themeRaw.cardStyle))
        ? String(themeRaw.cardStyle)
        : 'solid') as QuizCardStyle,
    },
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
      attemptLimitPerEmail: false,
      shuffleQuestions: false,
      shuffleOptions: false,
      showScoreImmediately: true,
      showAnswersAfterSubmit: false,
      passPercent: 50,
      accessCodeHash: '',
      theme: DEFAULT_THEME,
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
} | null> {
  const path = `quizzes/${quizId}`;
  try {
    const quizSnap = await getDoc(doc(db, 'quizzes', quizId));
    if (!quizSnap.exists()) return null;
    const quiz = mapQuizDoc(quizSnap.id, quizSnap.data());

    const [qSnap, optSnap, akSnap, ffSnap] = await Promise.all([
      getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
      getDocs(collection(db, 'quizzes', quizId, 'options')),
      getDocs(collection(db, 'quizzes', quizId, 'answerKeys')),
      getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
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

    return { quiz, questions, formFields };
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
    attemptLimitPerEmail: boolean;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    showScoreImmediately: boolean;
    showAnswersAfterSubmit: boolean;
    passPercent: number;
    accessCodeHash: string;
    theme: QuizTheme;
    tabSwitchTracking: boolean;
  },
  questions: EditableQuestion[],
  formFields: FormFieldDoc[],
  slugSync?: {
    ownerId: string;
    status: QuizStatus;
    currentSlug: string;
    slugCustomized?: boolean;
  }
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
      attemptLimitPerEmail: Boolean(quizPatch.attemptLimitPerEmail),
      shuffleQuestions: Boolean(quizPatch.shuffleQuestions),
      shuffleOptions: Boolean(quizPatch.shuffleOptions),
      showScoreImmediately: Boolean(quizPatch.showScoreImmediately),
      showAnswersAfterSubmit: Boolean(quizPatch.showAnswersAfterSubmit),
      passPercent: Math.max(0, Math.min(100, Number(quizPatch.passPercent) || 0)),
      accessCodeHash: quizPatch.accessCodeHash.slice(0, 128),
      theme: {
        primary: quizPatch.theme.primary.slice(0, 24),
        background: quizPatch.theme.background.slice(0, 24),
        textColor: (quizPatch.theme.textColor || DEFAULT_THEME.textColor).slice(0, 24),
        buttonTextColor: (quizPatch.theme.buttonTextColor || DEFAULT_THEME.buttonTextColor).slice(0, 24),
        logoUrl: sanitizeImageField(quizPatch.theme.logoUrl),
        bannerUrl: sanitizeImageField(quizPatch.theme.bannerUrl),
        backgroundImageUrl: sanitizeImageField(quizPatch.theme.backgroundImageUrl),
        welcomeCoverUrl: sanitizeImageField(quizPatch.theme.welcomeCoverUrl),
        cardStyle: quizPatch.theme.cardStyle || 'solid',
      },
      tabSwitchTracking: Boolean(quizPatch.tabSwitchTracking),
      updatedAt: serverTimestamp(),
    });

    // Fetch existing subcollection IDs to delete removed docs cleanly
    const [existingQ, existingOpt, existingAk, existingFf] = await Promise.all([
      getDocs(collection(db, 'quizzes', quizId, 'questions')),
      getDocs(collection(db, 'quizzes', quizId, 'options')),
      getDocs(collection(db, 'quizzes', quizId, 'answerKeys')),
      getDocs(collection(db, 'quizzes', quizId, 'formFields')),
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
      description: data.quiz.description,
      welcomeMessage: data.quiz.welcomeMessage,
      thankYouMessage: data.quiz.thankYouMessage,
      resultMessage: data.quiz.resultMessage,
      startAt: data.quiz.startAt ? Timestamp.fromDate(data.quiz.startAt) : null,
      endAt: data.quiz.endAt ? Timestamp.fromDate(data.quiz.endAt) : null,
      timeLimitMinutes: data.quiz.timeLimitMinutes,
      attemptLimitPerEmail: data.quiz.attemptLimitPerEmail,
      shuffleQuestions: data.quiz.shuffleQuestions,
      shuffleOptions: data.quiz.shuffleOptions,
      showScoreImmediately: data.quiz.showScoreImmediately,
      showAnswersAfterSubmit: data.quiz.showAnswersAfterSubmit,
      passPercent: data.quiz.passPercent,
      accessCodeHash: '',
      theme: data.quiz.theme,
      slug: '',
      slugCustomized: false,
      status: 'draft',
      tabSwitchTracking: data.quiz.tabSwitchTracking,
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
        attemptLimitPerEmail: data.quiz.attemptLimitPerEmail,
        shuffleQuestions: data.quiz.shuffleQuestions,
        shuffleOptions: data.quiz.shuffleOptions,
        showScoreImmediately: data.quiz.showScoreImmediately,
        showAnswersAfterSubmit: data.quiz.showAnswersAfterSubmit,
        passPercent: data.quiz.passPercent,
        accessCodeHash: '',
        theme: data.quiz.theme,
        tabSwitchTracking: data.quiz.tabSwitchTracking,
      },
      clonedQuestions,
      clonedFields,
      {
        ownerId,
        status: 'draft',
        currentSlug: '',
        slugCustomized: false,
      }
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
    const [qSnap, optSnap, akSnap, ffSnap, respSnap, ownerSlugsSnap] = await Promise.all([
      getDocs(collection(db, 'quizzes', quiz.id, 'questions')),
      getDocs(collection(db, 'quizzes', quiz.id, 'options')),
      getDocs(collection(db, 'quizzes', quiz.id, 'answerKeys')),
      getDocs(collection(db, 'quizzes', quiz.id, 'formFields')),
      getDocs(collection(db, 'quizzes', quiz.id, 'responses')),
      getDocs(query(collection(db, 'slugs'), where('ownerId', '==', ownerId))),
    ]);

    const deleteRefs = [
      ...qSnap.docs.map((d) => d.ref),
      ...optSnap.docs.map((d) => d.ref),
      ...akSnap.docs.map((d) => d.ref),
      ...ffSnap.docs.map((d) => d.ref),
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

    await deleteQuizStorageFolder(ownerId, quiz.id);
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
    const ansSnap = await getDocs(
      collection(db, 'quizzes', quiz.id, 'responses', responseId, 'answers')
    );
    const batch = writeBatch(db);
    for (const a of ansSnap.docs) {
      batch.delete(a.ref);
    }
    batch.delete(doc(db, 'quizzes', quiz.id, 'responses', responseId));
    await batch.commit();

    await updateDoc(doc(db, 'quizzes', quiz.id), {
      responseCount: Math.max(0, quiz.responseCount - 1),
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

export async function getPublicQuizBySlug(slug: string): Promise<{
  quiz: QuizDoc;
  questions: QuestionDoc[];
  formFields: FormFieldDoc[];
  redirectToSlug?: string;
} | null> {
  const cleanSlug = slug.trim().toLowerCase();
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
          redirectToSlug: canonicalSlug,
        };
      }
    }

    if (quiz.status !== 'published') {
      return { quiz, questions: [], formFields: [] };
    }

    const [qSnap, ffSnap] = await Promise.all([
      getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('position', 'asc'))),
      getDocs(query(collection(db, 'quizzes', quizId, 'formFields'), orderBy('position', 'asc'))),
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

    return { quiz, questions, formFields };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, slugPath);
  }
}

export async function getOwnerPreviewQuiz(quizId: string): Promise<{
  quiz: QuizDoc;
  questions: EditableQuestion[];
  formFields: FormFieldDoc[];
} | null> {
  const data = await getQuizBuilderData(quizId);
  if (!data) return null;
  return {
    quiz: data.quiz,
    questions: data.questions,
    formFields: data.formFields.filter((f) => f.enabled),
  };
}

export async function lockQuizQuestionStep(payload: {
  quizId: string;
  sessionId: string;
  questionId: string;
  answer: StudentAnswerDraft;
}): Promise<void> {
  const callable = httpsCallable<
    {
      mode: 'lock_step';
      quizId: string;
      databaseId: string;
      sessionId: string;
      questionId: string;
      answer: StudentAnswerDraft;
    },
    { locked: boolean }
  >(functions, 'submitQuizResponse');
  try {
    await callable({
      mode: 'lock_step',
      quizId: payload.quizId,
      databaseId: firestoreDatabaseId,
      sessionId: payload.sessionId,
      questionId: payload.questionId,
      answer: {
        selectedOptionIds: Array.isArray(payload.answer.selectedOptionIds)
          ? payload.answer.selectedOptionIds
          : [],
        text: typeof payload.answer.text === 'string' ? payload.answer.text : '',
      },
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'functions/failed-precondition') {
      throw err;
    }
    // Ignore when Cloud Function is not yet deployed or transient lock error (final submit grades everything)
    if (
      code === 'functions/not-found' ||
      code === 'functions/internal' ||
      msg.toLowerCase().includes('not-found') ||
      msg.toLowerCase().includes('network') ||
      msg.toLowerCase().includes('failed to fetch')
    ) {
      return;
    }
  }
}

export async function submitQuizToCloudFunction(payload: {
  quizId: string;
  accessCode?: string;
  sessionId: string;
  startedAtMs: number;
  tabSwitchCount: number;
  deviceInfo: { browser: string; os: string; userAgent: string };
  respondentDetails: Record<string, string>;
  answers: Record<string, StudentAnswerDraft>;
}): Promise<SubmissionResult> {
  const callable = httpsCallable<
    typeof payload & { mode: 'submit'; databaseId: string },
    SubmissionResult
  >(functions, 'submitQuizResponse');

  const normalizedAnswers: Record<string, StudentAnswerDraft> = {};
  for (const [qId, ans] of Object.entries(payload.answers || {})) {
    normalizedAnswers[qId] = {
      selectedOptionIds: Array.isArray(ans?.selectedOptionIds)
        ? ans.selectedOptionIds.filter((id): id is string => typeof id === 'string')
        : [],
      text: typeof ans?.text === 'string' ? ans.text : '',
    };
  }

  const res = await callable({
    ...payload,
    answers: normalizedAnswers,
    mode: 'submit',
    databaseId: firestoreDatabaseId,
  });
  return res.data;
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
      questionText: q.text,
      userAnswerText,
      correctAnswerText,
      isCorrect,
      pointsAwarded,
      maxPoints: q.points,
    });
  }

  const roundedScore = Math.round(score * 100) / 100;
  const percentage =
    totalPoints > 0 ? Math.max(0, Math.round((roundedScore / totalPoints) * 10000) / 100) : 0;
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
