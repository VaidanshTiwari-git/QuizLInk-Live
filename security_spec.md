# QuizLink Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Only an authenticated, email-verified user whose `uid` matches `quiz.ownerId` can read draft quizzes, edit quiz settings/questions/options/answerKeys/formFields, read/list/grade responses, or delete quizzes/responses.
2. **Zero Answer-Key Leakage**: Public/unauthenticated users and non-owner signed-in users can NEVER read `quizzes/{quizId}/answerKeys/{questionId}` or `quizzes/{quizId}/options/{optionId}` (which contain `isCorrect`).
3. **Controlled Student Submission & Owner Grading**: Unauthenticated students can ONLY create ungraded submissions (`graded == false`, `score == 0`, `percentage == 0`, `passed == false`, `rank == 0`) on quizzes whose `status == 'published'` and whose `startAt`/`endAt` window is currently open (`isQuizOpenForSubmission`). Students cannot read any `responses` or `answers`, cannot submit to paused/closed/draft/expired quizzes, and cannot update existing responses. Only the verified quiz owner can read and grade `responses` and `answers`.
4. **Attempt Lock Privacy**: `quizzes/{quizId}/attemptLocks/{lockId}` stores only a timestamp keyed by SHA-256 hash of `quizId:email` (no PII), can only be `get`-checked or created once on open quizzes with `attemptLimitPerEmail == true`, and can never be listed or updated by students.
5. **Slug Uniqueness & Controlled Public Lookup**: Public clients look up a quiz by slug via `get` on `/slugs/{slug}` (never `list` on `/slugs` or `/quizzes`) and can only `get` `/quizzes/{quizId}` when `status in ['published', 'paused', 'closed']`.
6. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified on update; `createdAt == request.time` on creation and `updatedAt == request.time` on quiz updates; `submittedAt == request.time` on student response creation.
7. **PII Isolation**: User profiles (`/users/{uid}`), student responses (`/quizzes/{quizId}/responses/{responseId}`), student answers, and audit logs (`/audit_log/{logId}`) are strictly unreadable by students or other owners.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Draft Quiz Read**: `GET /quizzes/draft-quiz-1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Student AnswerKey Read**: `GET /quizzes/pub-quiz-1/answerKeys/q1` with `auth = null` or non-owner `uid` -> `PERMISSION_DENIED`.
3. **Student Options (`isCorrect`) Read**: `GET /quizzes/pub-quiz-1/options/opt1` with `auth = null` -> `PERMISSION_DENIED`.
4. **Student Response Read / List**: `GET /quizzes/pub-quiz-1/responses/resp1` or `LIST /quizzes/pub-quiz-1/responses` with `auth = null` or non-owner `uid` -> `PERMISSION_DENIED`.
5. **Submission to Paused / Closed / Scheduled-Closed Quiz**: `CREATE /quizzes/paused-quiz-1/responses/resp1` -> `PERMISSION_DENIED`.
6. **Student Self-Grading Forgery**: `CREATE /quizzes/pub-quiz-1/responses/resp1` with `graded: true` or `score: 100` -> `PERMISSION_DENIED`.
7. **Cross-Owner Quiz Scrape**: `LIST /quizzes` without `where('ownerId', '==', auth.uid)` -> `PERMISSION_DENIED`.
8. **Cross-Owner Response Read**: `GET /quizzes/ownerA-quiz/responses/resp1` as `ownerB` -> `PERMISSION_DENIED`.
9. **Shadow Field Injection on Quiz / Response**: `CREATE /quizzes/q1` or `CREATE /quizzes/pub-quiz-1/responses/r1` with extra ghost key `isVerified: true` -> `PERMISSION_DENIED`.
10. **OwnerId Spoofing / Tampering**: `CREATE /quizzes/q1` with `ownerId: "victim-uid"` != `auth.uid`, or `UPDATE` changing `ownerId` -> `PERMISSION_DENIED`.
11. **Path Variable ID Poisoning**: `CREATE /quizzes/` + 200-char ID or invalid characters -> `PERMISSION_DENIED`.
12. **Timestamp / Email-Verification Forgery**: `CREATE /quizzes/q1` with backdated `createdAt` != `request.time` or `email_verified: false` -> `PERMISSION_DENIED`.
