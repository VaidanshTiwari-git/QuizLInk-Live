"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitQuizResponse = void 0;
exports.normalizeAnswerEntry = normalizeAnswerEntry;
exports.gradeQuestionSafely = gradeQuestionSafely;
const crypto_1 = require("crypto");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const app = (0, app_1.getApps)().length ? (0, app_1.getApp)() : (0, app_1.initializeApp)();
const FRIENDLY_SUBMIT_ERROR = 'Something went wrong while submitting. Please tap Submit again.';
function getDb(databaseId) {
    const targetDb = databaseId || process.env.FIRESTORE_DATABASE_ID || '(default)';
    if (!targetDb || targetDb === '(default)') {
        return (0, firestore_1.getFirestore)(app);
    }
    return (0, firestore_1.getFirestore)(app, targetDb);
}
function sha256Hex(value) {
    return (0, crypto_1.createHash)('sha256').update(value).digest('hex');
}
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}
function isValidPhone(phone) {
    const cleaned = phone.replace(/[\s\-()]/g, '');
    return /^\+?[0-9]{7,15}$/.test(cleaned);
}
function toMillisSafe(val) {
    if (!val)
        return null;
    if (val instanceof firestore_1.Timestamp)
        return val.toMillis();
    if (val instanceof Date) {
        const ms = val.getTime();
        return Number.isFinite(ms) ? ms : null;
    }
    if (typeof val === 'object') {
        const obj = val;
        if (typeof obj.toMillis === 'function') {
            const ms = obj.toMillis();
            return Number.isFinite(ms) ? ms : null;
        }
        const secs = typeof obj.seconds === 'number'
            ? obj.seconds
            : typeof obj._seconds === 'number'
                ? obj._seconds
                : null;
        if (secs !== null && Number.isFinite(secs)) {
            return secs * 1000;
        }
    }
    return null;
}
function normalizeAnswerEntry(raw) {
    const rawOptionIds = Array.isArray(raw?.selectedOptionIds)
        ? raw.selectedOptionIds
        : typeof raw?.selectedOptionIds === 'string' && raw.selectedOptionIds.trim()
            ? [raw.selectedOptionIds.trim()]
            : [];
    const selectedOptionIds = Array.from(new Set(rawOptionIds
        .filter((id) => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim())));
    const text = typeof raw?.text === 'string' ? raw.text.slice(0, 2000) : '';
    return { selectedOptionIds, text };
}
function answersEqual(a, b) {
    const sortedA = [...a.selectedOptionIds].sort();
    const sortedB = [...b.selectedOptionIds].sort();
    return (a.text === b.text &&
        sortedA.length === sortedB.length &&
        sortedA.every((val, idx) => val === sortedB[idx]));
}
function gradeQuestionSafely(params) {
    const { question: q, answerKey, submittedRaw, quizId = '' } = params;
    const qId = q.id;
    const points = Number.isFinite(Number(q.points)) ? Math.max(0, Number(q.points)) : 0;
    const negativePoints = Number.isFinite(Number(q.negativePoints))
        ? Math.max(0, Number(q.negativePoints))
        : 0;
    const qType = typeof q.type === 'string' ? q.type : 'single';
    const submitted = normalizeAnswerEntry(submittedRaw);
    const submittedText = submitted.text;
    const safePublicOptions = Array.isArray(q.publicOptions)
        ? q.publicOptions
            .filter((o) => Boolean(o && typeof o === 'object' && typeof o.id === 'string' && o.id.trim()))
            .map((o) => ({
            id: o.id.trim(),
            text: typeof o.text === 'string' ? o.text : String(o.text ?? o.id),
        }))
        : [];
    const optionTextMap = new Map(safePublicOptions.map((o) => [o.id, o.text]));
    const validOptionIds = new Set(safePublicOptions.map((o) => o.id));
    // Keep valid option IDs cleanly without crashing if a stale/missing option ID is sent
    const validSelectedOptionIds = validOptionIds.size > 0
        ? submitted.selectedOptionIds.filter((id) => validOptionIds.has(id))
        : submitted.selectedOptionIds;
    if (submitted.selectedOptionIds.length !== validSelectedOptionIds.length) {
        console.warn('Ignored unrecognized option ID(s) during grading', {
            quizId,
            questionId: qId,
            submittedOptionIds: submitted.selectedOptionIds,
            validOptionIds: Array.from(validOptionIds),
        });
    }
    if (!answerKey) {
        console.warn('Missing answerKey document during grading; recording 0 points', {
            quizId,
            questionId: qId,
            questionType: qType,
        });
        const userAnswerText = qType === 'short'
            ? submittedText.trim() || 'No answer'
            : validSelectedOptionIds.map((id) => optionTextMap.get(id) || id).join(', ') || 'No answer';
        return {
            questionId: qId,
            questionText: String(q.text || ''),
            selectedOptionIds: validSelectedOptionIds,
            text: submittedText,
            isCorrect: false,
            pointsAwarded: 0,
            maxPoints: points,
            userAnswerText,
            correctAnswerText: '',
        };
    }
    const safeCorrectOptionIds = (Array.isArray(answerKey.correctOptionIds)
        ? answerKey.correctOptionIds
        : [])
        .filter((id) => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim());
    const safeCorrectText = typeof answerKey.correctText === 'string' ? answerKey.correctText : '';
    let isCorrect = false;
    let wasAnswered = false;
    let userAnswerText = '';
    let correctAnswerText = '';
    if (qType === 'short') {
        const normalizedSubmitted = submittedText.trim().toLowerCase();
        const normalizedExpected = safeCorrectText.trim().toLowerCase();
        wasAnswered = normalizedSubmitted.length > 0;
        isCorrect = wasAnswered && normalizedExpected.length > 0 && normalizedSubmitted === normalizedExpected;
        userAnswerText = submittedText.trim() || 'No answer';
        correctAnswerText = safeCorrectText.trim();
    }
    else if (qType === 'multiple') {
        wasAnswered = validSelectedOptionIds.length > 0;
        const expectedSet = new Set(safeCorrectOptionIds);
        isCorrect =
            wasAnswered &&
                expectedSet.size > 0 &&
                validSelectedOptionIds.length === expectedSet.size &&
                validSelectedOptionIds.every((id) => expectedSet.has(id));
        userAnswerText =
            validSelectedOptionIds.map((id) => optionTextMap.get(id) || id).join(', ') || 'No answer';
        correctAnswerText = safeCorrectOptionIds
            .map((id) => optionTextMap.get(id) || id)
            .join(', ');
    }
    else {
        wasAnswered = validSelectedOptionIds.length > 0;
        const firstSelected = validSelectedOptionIds.length === 1 ? validSelectedOptionIds[0] : undefined;
        isCorrect = Boolean(firstSelected && safeCorrectOptionIds.includes(firstSelected));
        userAnswerText =
            validSelectedOptionIds.map((id) => optionTextMap.get(id) || id).join(', ') || 'No answer';
        correctAnswerText = safeCorrectOptionIds
            .map((id) => optionTextMap.get(id) || id)
            .join(', ');
    }
    let pointsAwarded = 0;
    if (isCorrect) {
        pointsAwarded = points;
    }
    else if (wasAnswered && negativePoints > 0) {
        pointsAwarded = -negativePoints;
    }
    return {
        questionId: qId,
        questionText: String(q.text || ''),
        selectedOptionIds: validSelectedOptionIds,
        text: submittedText,
        isCorrect,
        pointsAwarded,
        maxPoints: points,
        userAnswerText,
        correctAnswerText,
    };
}
exports.submitQuizResponse = (0, https_1.onCall)({ cors: true }, async (request) => {
    const data = request.data;
    try {
        if (!data || typeof data !== 'object') {
            throw new https_1.HttpsError('invalid-argument', 'Missing submission payload.');
        }
        const mode = data.mode === 'lock_step' ? 'lock_step' : 'submit';
        const { quizId, databaseId, sessionId } = data;
        if (typeof quizId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(quizId)) {
            throw new https_1.HttpsError('invalid-argument', 'Invalid quiz ID.');
        }
        if (typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{8,128}$/.test(sessionId)) {
            throw new https_1.HttpsError('invalid-argument', 'Invalid session token.');
        }
        const db = getDb(databaseId);
        const quizRef = db.collection('quizzes').doc(quizId);
        const activeSessionRef = quizRef.collection('activeSessions').doc(sessionId);
        // Mode 1: Progressive forward-only answer locking (server-enforced no-going-back)
        if (mode === 'lock_step') {
            const questionId = data.questionId;
            if (typeof questionId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(questionId)) {
                throw new https_1.HttpsError('invalid-argument', 'Invalid question ID.');
            }
            const quizSnap = await quizRef.get();
            if (!quizSnap.exists) {
                throw new https_1.HttpsError('not-found', 'Quiz not found.');
            }
            const quiz = quizSnap.data() || {};
            if (quiz.status !== 'published') {
                throw new https_1.HttpsError('failed-precondition', 'Quiz is not currently accepting responses.');
            }
            const normalized = normalizeAnswerEntry(data.answer);
            await db.runTransaction(async (tx) => {
                const sessionSnap = await tx.get(activeSessionRef);
                const existingData = sessionSnap.exists ? sessionSnap.data() || {} : {};
                const lockedAnswers = existingData.lockedAnswers || {};
                if (lockedAnswers[questionId]) {
                    // Idempotent when identical answer is sent again by a retry; block edits
                    if (answersEqual(lockedAnswers[questionId], normalized)) {
                        return;
                    }
                    throw new https_1.HttpsError('failed-precondition', 'This question has already been submitted and cannot be modified.');
                }
                tx.set(activeSessionRef, {
                    lockedAnswers: {
                        ...lockedAnswers,
                        [questionId]: normalized,
                    },
                    updatedAt: firestore_1.Timestamp.now(),
                }, { merge: true });
            });
            return { locked: true, questionId };
        }
        // Mode 2: Final grading and submission
        const { accessCode, startedAtMs, tabSwitchCount = 0, deviceInfo = {}, respondentDetails, answers: rawAnswers, } = data;
        if (typeof startedAtMs !== 'number' || !Number.isFinite(startedAtMs) || startedAtMs <= 0) {
            throw new https_1.HttpsError('invalid-argument', 'Invalid start timestamp.');
        }
        if (!respondentDetails || typeof respondentDetails !== 'object') {
            throw new https_1.HttpsError('invalid-argument', 'Missing respondent details.');
        }
        // Build normalized answers map (allow empty object if student submitted with all unanswered)
        const answersMap = {};
        if (Array.isArray(rawAnswers)) {
            const seen = new Set();
            for (const entry of rawAnswers) {
                if (!entry || typeof entry.questionId !== 'string') {
                    throw new https_1.HttpsError('invalid-argument', 'Malformed answer entry.');
                }
                if (seen.has(entry.questionId)) {
                    throw new https_1.HttpsError('invalid-argument', `Duplicate answer submitted for question ${entry.questionId}.`);
                }
                seen.add(entry.questionId);
                answersMap[entry.questionId] = normalizeAnswerEntry(entry);
            }
        }
        else if (rawAnswers && typeof rawAnswers === 'object') {
            for (const [qId, val] of Object.entries(rawAnswers)) {
                if (val && typeof val === 'object') {
                    answersMap[qId] = normalizeAnswerEntry(val);
                }
            }
        }
        const quizSnap = await quizRef.get();
        if (!quizSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Quiz not found.');
        }
        const quiz = quizSnap.data() || {};
        const nowMs = Date.now();
        const nowTs = firestore_1.Timestamp.fromMillis(nowMs);
        // 1. Verify quiz status & schedule
        if (quiz.status === 'paused') {
            throw new https_1.HttpsError('failed-precondition', 'This quiz is temporarily paused by the organizer.');
        }
        if (quiz.status === 'closed') {
            throw new https_1.HttpsError('failed-precondition', 'This quiz is closed and no longer accepting responses.');
        }
        if (quiz.status !== 'published') {
            throw new https_1.HttpsError('failed-precondition', 'This quiz is not currently accepting responses.');
        }
        const startAtMs = toMillisSafe(quiz.startAt);
        const endAtMs = toMillisSafe(quiz.endAt);
        if (startAtMs !== null && startAtMs > nowMs) {
            throw new https_1.HttpsError('failed-precondition', 'This quiz has not opened yet.');
        }
        if (endAtMs !== null && endAtMs < nowMs) {
            throw new https_1.HttpsError('failed-precondition', 'This quiz has ended and is no longer accepting responses.');
        }
        // 2. Verify access code if required
        if (quiz.accessCodeHash && typeof quiz.accessCodeHash === 'string' && quiz.accessCodeHash.length > 0) {
            const providedHash = sha256Hex(`${quizId}:${(accessCode || '').trim()}`);
            if (providedHash !== quiz.accessCodeHash) {
                throw new https_1.HttpsError('permission-denied', 'Invalid access code.');
            }
        }
        // 3. Verify time limit (with 45s grace for auto-submission network latency)
        const rawElapsedSeconds = Math.max(0, Math.round((nowMs - startedAtMs) / 1000));
        const timeLimitMinutes = Number(quiz.timeLimitMinutes || 0);
        if (timeLimitMinutes > 0 && rawElapsedSeconds > timeLimitMinutes * 60 + 45) {
            throw new https_1.HttpsError('deadline-exceeded', 'Quiz time limit exceeded.');
        }
        const durationSeconds = timeLimitMinutes > 0 ? Math.min(rawElapsedSeconds, timeLimitMinutes * 60) : rawElapsedSeconds;
        // 4. Validate respondent details against formFields
        const formFieldsSnap = await quizRef.collection('formFields').orderBy('position', 'asc').get();
        const sanitizedDetails = {};
        let emailValue = '';
        for (const fieldDoc of formFieldsSnap.docs) {
            const field = fieldDoc.data();
            if (!field.enabled)
                continue;
            const rawVal = respondentDetails[field.key];
            const strVal = typeof rawVal === 'string' ? rawVal.trim().slice(0, 500) : '';
            if ((field.required || field.type === 'email') && !strVal) {
                throw new https_1.HttpsError('invalid-argument', `Missing required field: ${field.label}`);
            }
            if (field.type === 'email') {
                const normalized = strVal.toLowerCase();
                if (!isValidEmail(normalized)) {
                    throw new https_1.HttpsError('invalid-argument', `Invalid email address in ${field.label}.`);
                }
                emailValue = normalized;
                sanitizedDetails[field.key] = normalized;
            }
            else if (field.type === 'phone') {
                if (strVal && !isValidPhone(strVal)) {
                    throw new https_1.HttpsError('invalid-argument', `Invalid phone number in ${field.label}.`);
                }
                sanitizedDetails[field.key] = strVal;
            }
            else {
                sanitizedDetails[field.key] = strVal;
            }
        }
        if (!emailValue) {
            const fallbackEmail = typeof respondentDetails.email === 'string' ? respondentDetails.email.trim().toLowerCase() : '';
            if (!isValidEmail(fallbackEmail)) {
                throw new https_1.HttpsError('invalid-argument', 'A valid email address is required.');
            }
            emailValue = fallbackEmail;
            sanitizedDetails.email = fallbackEmail;
        }
        // 5. Block duplicate submissions & check locked forward-only steps
        const responseRef = quizRef.collection('responses').doc(sessionId);
        const [existingSession, activeSessionSnap] = await Promise.all([
            responseRef.get(),
            activeSessionRef.get(),
        ]);
        if (existingSession.exists) {
            throw new https_1.HttpsError('already-exists', 'This quiz session has already been submitted.');
        }
        const lockedAnswers = activeSessionSnap.exists ? activeSessionSnap.data()?.lockedAnswers || {} : {};
        // Enforce immutability of any question already marked as submitted via lock_step
        for (const [lockedQId, lockedAns] of Object.entries(lockedAnswers)) {
            const normalizedLocked = normalizeAnswerEntry(lockedAns);
            const incomingAns = answersMap[lockedQId];
            if (incomingAns && !answersEqual(incomingAns, normalizedLocked)) {
                throw new https_1.HttpsError('failed-precondition', 'Cannot change an answer to a question already marked as submitted.');
            }
            answersMap[lockedQId] = normalizedLocked;
        }
        const emailAttemptsSnap = await quizRef
            .collection('responses')
            .where('email', '==', emailValue)
            .get();
        if (quiz.attemptLimitPerEmail && !emailAttemptsSnap.empty) {
            throw new https_1.HttpsError('already-exists', 'A response has already been submitted for this email address.');
        }
        const attemptNumber = emailAttemptsSnap.size + 1;
        // 6. Fetch questions & owner-only answerKeys and grade
        const [questionsSnap, answerKeysSnap] = await Promise.all([
            quizRef.collection('questions').orderBy('position', 'asc').get(),
            quizRef.collection('answerKeys').get(),
        ]);
        const answerKeyMap = new Map();
        for (const docSnap of answerKeysSnap.docs) {
            const ak = docSnap.data();
            answerKeyMap.set(docSnap.id, {
                type: typeof ak.type === 'string' ? ak.type : 'single',
                correctOptionIds: Array.isArray(ak.correctOptionIds) ? ak.correctOptionIds : [],
                correctText: typeof ak.correctText === 'string' ? ak.correctText : '',
            });
        }
        let totalPoints = 0;
        let score = 0;
        const gradedAnswers = [];
        for (const qDoc of questionsSnap.docs) {
            const q = qDoc.data();
            const qId = qDoc.id;
            const graded = gradeQuestionSafely({
                quizId,
                question: {
                    id: qId,
                    text: String(q.text || ''),
                    type: String(q.type || 'single'),
                    points: Number(q.points ?? 0),
                    negativePoints: Number(q.negativePoints ?? 0),
                    publicOptions: Array.isArray(q.publicOptions) ? q.publicOptions : [],
                },
                answerKey: answerKeyMap.get(qId),
                submittedRaw: answersMap[qId],
            });
            totalPoints += graded.maxPoints;
            score += graded.pointsAwarded;
            gradedAnswers.push(graded);
        }
        const roundedScore = Math.round(score * 100) / 100;
        const percentage = totalPoints > 0
            ? Math.max(0, Math.round((roundedScore / totalPoints) * 10000) / 100)
            : 0;
        const passPercent = Number(quiz.passPercent ?? 50);
        const passed = percentage >= passPercent;
        // 7. Compute rank among existing submissions
        const higherScoresSnap = await quizRef
            .collection('responses')
            .where('score', '>', roundedScore)
            .get();
        const rank = higherScoresSnap.size + 1;
        const cleanDeviceInfo = {
            browser: deviceInfo && typeof deviceInfo.browser === 'string'
                ? deviceInfo.browser.slice(0, 80)
                : 'Unknown',
            os: deviceInfo && typeof deviceInfo.os === 'string' ? deviceInfo.os.slice(0, 80) : 'Unknown',
            userAgent: deviceInfo && typeof deviceInfo.userAgent === 'string'
                ? deviceInfo.userAgent.slice(0, 300)
                : '',
        };
        // 8. Persist atomically & clean up activeSession
        await db.runTransaction(async (tx) => {
            const [freshCheck, freshActiveSnap] = await Promise.all([
                tx.get(responseRef),
                tx.get(activeSessionRef),
            ]);
            if (freshCheck.exists) {
                throw new https_1.HttpsError('already-exists', 'This quiz session has already been submitted.');
            }
            tx.set(responseRef, {
                respondentDetails: sanitizedDetails,
                email: emailValue,
                score: roundedScore,
                totalPoints,
                percentage,
                passed,
                rank,
                startedAt: firestore_1.Timestamp.fromMillis(startedAtMs),
                submittedAt: nowTs,
                durationSeconds,
                attemptNumber,
                sessionId,
                tabSwitchCount: Math.max(0, Math.min(9999, Math.floor(Number(tabSwitchCount) || 0))),
                deviceInfo: cleanDeviceInfo,
            });
            for (const ans of gradedAnswers) {
                const ansRef = responseRef.collection('answers').doc(ans.questionId);
                tx.set(ansRef, {
                    selectedOptionIds: ans.selectedOptionIds,
                    text: ans.text,
                    isCorrect: ans.isCorrect,
                    pointsAwarded: ans.pointsAwarded,
                });
            }
            tx.update(quizRef, {
                responseCount: firestore_1.FieldValue.increment(1),
                updatedAt: nowTs,
            });
            if (freshActiveSnap.exists) {
                tx.delete(activeSessionRef);
            }
        });
        // 9. Return ONLY what the owner allowed students to see
        const showScoreImmediately = Boolean(quiz.showScoreImmediately);
        const showAnswersAfterSubmit = Boolean(quiz.showAnswersAfterSubmit);
        return {
            responseId: sessionId,
            thankYouMessage: String(quiz.thankYouMessage || 'Thank you for completing the quiz!'),
            resultMessage: String(quiz.resultMessage || ''),
            showScoreImmediately,
            showAnswersAfterSubmit,
            ...(showScoreImmediately
                ? {
                    score: roundedScore,
                    totalPoints,
                    percentage,
                    passed,
                    rank,
                    durationSeconds,
                    passPercent,
                }
                : {}),
            ...(showAnswersAfterSubmit
                ? {
                    answerReview: gradedAnswers.map((a) => ({
                        questionId: a.questionId,
                        questionText: a.questionText,
                        userAnswerText: a.userAnswerText,
                        correctAnswerText: a.correctAnswerText,
                        isCorrect: a.isCorrect,
                        pointsAwarded: a.pointsAwarded,
                        maxPoints: a.maxPoints,
                    })),
                }
                : {}),
        };
    }
    catch (err) {
        if (err instanceof https_1.HttpsError) {
            throw err;
        }
        console.error('submitQuizResponse unexpected error:', {
            quizId: data?.quizId,
            sessionId: data?.sessionId,
            mode: data?.mode,
            questionId: data?.questionId,
            errorMessage: err instanceof Error ? err.message : String(err),
            errorStack: err instanceof Error ? err.stack : undefined,
        });
        throw new https_1.HttpsError('internal', FRIENDLY_SUBMIT_ERROR);
    }
});
//# sourceMappingURL=index.js.map