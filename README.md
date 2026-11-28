# QuizLink

QuizLink is a mobile-first assessment builder and automated grading platform built with React, TypeScript, Tailwind CSS, and Firebase (Authentication, Cloud Firestore, and Cloud Functions).

Organizers sign in with Google to create customized quizzes, configure student registration fields, share short links and downloadable QR codes, grade submissions securely on the server, and inspect live response analytics. Students take quizzes without creating an account.

---

## Architecture Overview

- `src/firebase/` — Firebase SDK initialization (`config.ts`), Google Auth context (`authContext.tsx`), and Firestore / Cloud Functions service layer (`quizService.ts`)
- `src/pages/` — Landing, Owner Dashboard, 5-Tab Quiz Builder, Share & QR, Live Responses Analytics, Response Detail, Public Student Quiz, and 404 pages
- `src/components/` — Top navigation bar, error boundary, confirmation modals, and spinners
- `src/utils/` — Cryptographic hashing/session shuffle (`crypto.ts`), validation/formatting/UA parsing (`format.ts`), and CSV/Excel `.xlsx` exports (`export.ts`)
- `functions/src/index.ts` — Firebase Cloud Function (`submitQuizResponse`) for server-side grading, attempt limits, duplicate-submission prevention, and rank calculation
- `firestore.rules` & `firebase-blueprint.json` — Firestore schema blueprint and hardened security rules

---

## 1. Firebase Project Setup

1. Create or select a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. **Authentication**:
   - Open **Build -> Authentication -> Sign-in method**.
   - Enable the **Google** provider and add your authorized domain(s).
3. **Cloud Firestore**:
   - Open **Build -> Firestore Database** and create your database.
   - Note the database ID if using a named database (default is `(default)`).
4. **Cloud Functions**:
   - Upgrade the Firebase project to the **Blaze (pay-as-you-go)** plan to deploy Cloud Functions.

---

## 2. Environment Variables

Copy `.env.example` to `.env.local` (or configure secrets in your hosting provider) and fill in your Firebase web app config:

```env
VITE_FIREBASE_API_KEY="your-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
VITE_FIREBASE_DATABASE_ID="(default)"
VITE_FIREBASE_FUNCTIONS_REGION="us-central1"
```

Configure these variables in the Secrets panel (or `.env.local` when developing locally).

If your Firestore database uses a non-default database ID, set `FIRESTORE_DATABASE_ID` in `functions/.env` before deploying Cloud Functions (or pass it from the client).

---

## 3. Deploying Firestore Rules & Cloud Functions

Install the Firebase CLI and authenticate:

```bash
npm install -g firebase-tools
firebase login
firebase use <your-project-id>
```

Install Cloud Functions dependencies and build:

```bash
cd functions
npm install
npm run build
cd ..
```

Deploy Firestore security rules and the grading Cloud Function:

```bash
firebase deploy --only firestore:rules
firebase deploy --only functions
```

To verify security rules locally with ESLint:

```bash
npx eslint firestore.rules
```

---

## 4. Using QuizLink (Create, Publish, Share, Export)

1. **Create a Quiz**: Sign in with Google on the landing page, click **Create new quiz**, and edit the **Details**, **Questions**, **Form Fields**, **Settings**, and **Theme** tabs. Drafts autosave to Firestore automatically.
2. **Preview**: Click **Preview** in the builder to test the student flow and grading screen in preview mode without saving responses.
3. **Publish & Share**: Click **Publish** to generate a unique 6-character slug (`/q/{slug}`). Use the **Share** page to copy the link, download a high-resolution PNG QR code, or pause/close the quiz.
4. **Analyze & Export**: Open **Responses** on any quiz to monitor live submissions, inspect score distribution and per-question accuracy charts, filter/search/sort rows, click any student for a printable detail breakdown, and export all or filtered rows to **CSV** or **Excel (.xlsx)**.

---

## 5. Test Plan

1. **End-to-End Mobile Submission**:
   - Create a quiz with at least 1 of each question type (Single, Multiple, True/False, Short text), enable Phone and Class form fields, and publish.
   - Open `/q/{slug}` on a smartphone viewport, fill in respondent details, check the privacy consent box, submit, and verify score/thank-you display.
2. **Answer Key Isolation Check**:
   - While taking a published quiz in the browser, open DevTools -> **Network** and **Sources/Elements**.
   - Confirm that `questions` documents contain only `publicOptions` (`id`, `text`, `position`) with **no `isCorrect` flag**, and that `answerKeys` and `options` return `PERMISSION_DENIED` if queried directly by a student.
3. **Multi-Owner Isolation**:
   - Sign in with a second Google account in an incognito window.
   - Confirm the second owner sees an empty dashboard and cannot read, edit, or view responses for the first owner's quizzes.
4. **Pause & Close Enforcement**:
   - Set a published quiz to **Paused**, reload `/q/{slug}` as a student, and confirm the paused message appears and submissions are blocked both in the UI and inside `submitQuizResponse`.
   - Repeat with **Closed** and confirm submissions are blocked.

---

## 6. Not Included in This Version (Phase 2 Roadmap)

The following features are intentionally excluded from v1 and can be added in Phase 2:

- **Email OTP Verification**: Add a callable Cloud Function generating time-limited OTP codes sent via SendGrid/Postmark/Resend, storing hashed OTPs in a server-only collection and verifying before issuing a signed session token.
- **Certificates, Certificate Emails & PDFs**: Trigger an `onDocumentCreated` Cloud Function on `quizzes/{quizId}/responses/{responseId}` when `passed === true` to render a PDF certificate (e.g., `pdf-lib`) to Cloud Storage and email it to the student.
- **Team Members & Roles**: Add a `quizzes/{quizId}/members/{uid}` subcollection (`editor`, `viewer`) and update `isQuizOwner` / `isQuizMember` helpers in `firestore.rules`.
- **Google Drive Integration**: Request Google Drive OAuth scopes (`drive.file`) on the client and upload exported CSV/XLSX reports directly via the Google Drive API.
- **Payments**: Integrate Stripe Checkout via Cloud Functions + Stripe webhooks to unlock paid quizzes or host subscriptions.
