# QuizLink

QuizLink is a mobile-first assessment builder and automated grading platform built with React, TypeScript, Tailwind CSS, and Firebase (Authentication and Cloud Firestore on the Spark free plan).

Organizers sign in with Google to create customized quizzes, configure student registration fields, share custom links and downloadable QR codes, automatically grade incoming submissions in the owner workspace, and inspect live response analytics. Students take quizzes without creating an account.

---

## Architecture Overview

- `src/firebase/` — Firebase SDK initialization from `VITE_FIREBASE_*` environment variables (`config.ts`), Google Auth context for owners (`authContext.tsx`), and Firestore service layer including in-app submission and owner grading (`quizService.ts`)
- `src/pages/` — Landing, Owner Dashboard, 5-Tab Quiz Builder, Share & QR, Live Responses Analytics, Response Detail, Public Student Quiz, and 404 pages
- `src/components/` — Top navigation bar, error boundary, confirmation modals, image field controls, and spinners
- `src/utils/` — Cryptographic hashing/session shuffle (`crypto.ts`), validation/formatting/UA parsing (`format.ts`), client-side image compression (`imageUpload.ts`), and CSV/Excel `.xlsx` exports (`export.ts`)
- `firestore.rules` & `firebase-blueprint.json` — Firestore schema blueprint and hardened security rules

---

## 1. Firebase Project Setup (Spark Plan)

1. Open your Firebase project (`quizlink-live`) in the [Firebase Console](https://console.firebase.google.com/).
2. **Authentication**:
   - Open **Build -> Authentication -> Sign-in method**.
   - Enable the **Google** provider and add your authorized domain(s).
3. **Cloud Firestore**:
   - Open **Build -> Firestore Database** and ensure the `(default)` database exists.
   - Paste the contents of `firestore.rules` into **Firestore Database -> Rules** and publish.

---

## 2. Environment Variables

Copy `.env.example` to `.env.local` (or configure secrets in your hosting provider) and fill in your `quizlink-live` Firebase web app config:

```env
VITE_FIREBASE_API_KEY="your-api-key"
VITE_FIREBASE_AUTH_DOMAIN="quizlink-live.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="quizlink-live"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
VITE_FIREBASE_DATABASE_ID="(default)"
```

---

## 3. Verifying Firestore Rules Locally

To verify security rules locally with ESLint:

```bash
npx eslint firestore.rules
```

---

## 4. Using QuizLink (Create, Publish, Share, Export)

1. **Create a Quiz**: Sign in with Google on the landing page, click **Create new quiz**, and edit the **Details**, **Questions**, **Form Fields**, **Settings**, and **Theme** tabs. Drafts autosave to Firestore automatically.
2. **Preview**: Click **Preview** in the builder to test the student flow and grading screen in preview mode without saving responses.
3. **Publish & Share**: Click **Publish** to generate a unique shareable slug (`/q/{slug}`). Use the **Share** page to copy the link, download a high-resolution PNG QR code, or pause/close the quiz.
4. **Analyze & Export**: Open **Responses** on any quiz to automatically grade incoming submissions, inspect score distribution and per-question accuracy charts, filter/search/sort rows, click any student for a printable detail breakdown, and export all or filtered rows to **CSV** or **Excel (.xlsx)**.

---

## 5. Student Quiz Anti-Screenshot & Copy Protection

The student quiz page (`/q/:slug` and `/preview/:quizId`) applies client-side deterrence controls that are **not** active on the organizer dashboard or response analytics pages:

- Displays a notice before starting (`"Screenshots and copying of this quiz are not allowed."`).
- Disables right-click, text selection (outside form inputs), and dragging on the quiz page.
- Blocks `Ctrl/Cmd+S`, `Ctrl/Cmd+P`, `Ctrl/Cmd+C`, `Ctrl/Cmd+U`, and `F12`, clears the clipboard with a warning on `PrintScreen`, and hides quiz content when printing.
- Blurs the quiz and shows `"Quiz paused. Return to this tab to continue."` when the tab loses focus or visibility while keeping the countdown timer running.
- Renders a faint, slowly drifting watermark displaying the student's name/email and current time.

> **Important limitation:** Website and browser-level protections cannot prevent someone from taking photos with an external phone camera or using OS/hardware-level capture tools, so these measures provide deterrence only.

