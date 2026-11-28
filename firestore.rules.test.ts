/**
 * Security Rules Verification Spec for QuizLink
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing
 */
export const dirtyDozenSecurityCases = [
  { name: 'Unauthenticated Draft Quiz Read', path: '/quizzes/draft-quiz-1', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Student AnswerKey Read', path: '/quizzes/pub-quiz-1/answerKeys/q1', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Student Options (isCorrect) Read', path: '/quizzes/pub-quiz-1/options/opt1', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Student Response Forgery', path: '/quizzes/pub-quiz-1/responses/resp1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-Owner Quiz Scrape', path: '/quizzes', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-Owner Response Read', path: '/quizzes/ownerA-quiz/responses/resp1', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection on Quiz', path: '/quizzes/q1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'OwnerId Spoofing on Create', path: '/quizzes/q1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable OwnerId Tampering on Update', path: '/quizzes/q1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Path Variable ID Poisoning', path: '/quizzes/' + 'x'.repeat(200), op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Timestamp Forgery', path: '/quizzes/q1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Write', path: '/quizzes/q1', op: 'create', expected: 'PERMISSION_DENIED' },
];
