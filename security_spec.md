# QuizLink Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Only an authenticated, email-verified user whose `uid` matches `quiz.ownerId` can read draft quizzes, edit quiz settings/questions/options/answerKeys/formFields, list responses, or delete quizzes/responses.
2. **Zero Answer-Key Leakage**: Public/unauthenticated users and non-owner signed-in users can NEVER read `quizzes/{quizId}/answerKeys/{questionId}` or `quizzes/{quizId}/options/{optionId}` (which contain `isCorrect`).
3. **Cloud-Function-Only Grading**: Client SDKs (including owners) cannot directly create or update `quizzes/{quizId}/responses/{responseId}` or `answers/{questionId}`. Only the server-side Firebase Cloud Function (`submitQuizResponse`) writes graded responses via Admin SDK.
4. **Slug Uniqueness & Controlled Public Lookup**: Public clients look up a quiz by its 6-character slug via `get` on `/slugs/{slug}` (never `list` on `/slugs` or `/quizzes`) and can only `get` `/quizzes/{quizId}` when `status in ['published', 'paused', 'closed']`.
5. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified on update; `createdAt == request.time` on creation and `updatedAt == request.time` on updates.
6. **PII Isolation**: User profiles (`/users/{uid}`), student responses (`/quizzes/{quizId}/responses/{responseId}`), and audit logs (`/audit_log/{logId}`) are strictly unreadable by other users or unauthenticated visitors.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Draft Quiz Read**: `GET /quizzes/draft-quiz-1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Student AnswerKey Read**: `GET /quizzes/pub-quiz-1/answerKeys/q1` with `auth = null` or non-owner `uid` -> `PERMISSION_DENIED`.
3. **Student Options (`isCorrect`) Read**: `GET /quizzes/pub-quiz-1/options/opt1` with `auth = null` -> `PERMISSION_DENIED`.
4. **Student Response Forgery**: `CREATE /quizzes/pub-quiz-1/responses/resp1` from client SDK -> `PERMISSION_DENIED`.
5. **Cross-Owner Quiz Scrape**: `LIST /quizzes` without `where('ownerId', '==', auth.uid)` -> `PERMISSION_DENIED`.
6. **Cross-Owner Response Read**: `GET /quizzes/ownerA-quiz/responses/resp1` as `ownerB` -> `PERMISSION_DENIED`.
7. **Shadow Field Injection on Quiz**: `CREATE /quizzes/q1` with extra ghost key `isVerified: true` -> `PERMISSION_DENIED`.
8. **OwnerId Spoofing on Create**: `CREATE /quizzes/q1` where `ownerId: "victim-uid"` != `auth.uid` -> `PERMISSION_DENIED`.
9. **Immutable OwnerId Tampering on Update**: `UPDATE /quizzes/q1` changing `ownerId` -> `PERMISSION_DENIED`.
10. **Path Variable ID Poisoning**: `CREATE /quizzes/` + 200-char ID or invalid characters -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: `CREATE /quizzes/q1` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
12. **Unverified Email Write**: `CREATE /quizzes/q1` with `email_verified: false` -> `PERMISSION_DENIED`.
