# Porsino | پرسینو

**An Open-Source Bilingual Online M.Sc. Examination & Analytical Assessment Platform**

Porsino is a full-stack web & PWA examination platform tailored for Iranian Master's Entrance Exams (**کنکور کارشناسی ارشد**) and structured academic testing. It features a NIST-aligned 5-role Matrix RBAC panel, real Gmail 6-digit OTP authentication & password reset, custom & official comprehensive exams, cookie + server draft persistence, anti-cheat focus monitoring, and analytical Konkoor negative-marking report cards.

---

## Key Features

* **Dual Exam Modes:**
  * **Custom Exam Builder:** Filter by academic field (`Field`), weighted subjects (`Subject`), topics (`Topic`), difficulty (`EASY` / `MEDIUM` / `HARD`), exam year, question count, and negative-marking ratio.
  * **Official Comprehensive Exams:** Pre-published timed exams authored by Question Designers or Admins.
* **Konkoor Negative-Marking Report Cards (کارنامه تحلیلی):**
  * Weighted and subject-by-subject percentage calculation (standard `3 wrong = 1 right` penalty, configurable).
  * Visual SVG charts (accuracy donut & subject performance bars), topic strength/weakness breakdown, printable layout, and full step-by-step explanatory solutions.
* **Timed & Protected Exam Arena:**
  * Server-enforced deadlines (`deadlineAt`), auto-syncing answers to browser cookies and PostgreSQL so progress survives refreshes, plus tab-switch / window-blur telemetry.
* **NIST-Aligned 5-Role Matrix RBAC:**
  * `ADMIN` (System Admin), `QUESTION_DESIGNER` (Authoring & JSON/CSV Bulk Import), `GRADER` (Short-Answer Evaluation & Score Appeals with Separation of Duties), `STUDENT` (Exams, Report Cards, Appeals), and `SUPPORT` (Tickets & Live Exam Session Monitoring).
  * Dynamic role creation and Page/Menu + Action Permission matrix UI.
* **Security & Real Gmail 6-Digit OTP:**
  * `HttpOnly` JWT cookie sessions with `tokenVersion` revocation, `helmet`, `zod` validation, `express-rate-limit`, account lockout after repeated failures, and `SecurityAuditLog`.
  * Real Gmail SMTP 6-digit OTP login & password reset (`crypto.randomInt` + HMAC-SHA256 verification).
* **Modernized Liquid Glass UI (FA/EN + Dark/Light + PWA):**
  * Responsive mobile-first Liquid Glass design with `Vazirmatn` (RTL Persian) and `Inter` (LTR English), Dark & Light theme switching, and Progressive Web App (`manifest.json` + service worker) support.

---

## Tech Stack

* **Frontend:** React 19, Vite 8, Tailwind CSS v4, i18next, Lucide Icons, Vitest
* **Backend:** Node.js, Express 5, Prisma ORM 6, Zod, Nodemailer, Helmet
* **Database:** PostgreSQL 18

---

## Installation & Setup

### 1. Clone & Install Dependencies

```bash
git clone git@github.com:AlirezaQasim/Porsino.git
cd Porsino

npm install
npm --prefix Backend install
npm --prefix Frontend install
```

### 2. Configure Environment Variables

Create `Backend/.env` from `Backend/.env.example`:

```bash
cp Backend/.env.example Backend/.env
```

Set your PostgreSQL connection string (`DATABASE_URL`), a strong random `JWT_SECRET`, and (for real 6-digit Gmail OTP emails) `GMAIL_USER` + `GMAIL_APP_PASSWORD`.

### 3. Run PostgreSQL Migration & Real Seed Data

```bash
cd Backend
npx prisma migrate dev --name init
npx prisma db seed
```

### 4. Run in Development

From the repository root:

```bash
npm run dev
```

* Frontend runs on `http://localhost:3000` (with `/api` proxied to Backend)
* Backend API runs on `http://localhost:8080`

---

## Tests & Production Build

```bash
# Backend unit tests
npm --prefix Backend test

# Frontend Vitest suite & Vite production build
npm --prefix Frontend test
npm --prefix Frontend run build
```
