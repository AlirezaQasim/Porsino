<div align="center">

# Porsino | پرسینو

**An Open-Source Bilingual Online M.Sc. Examination & Analytical Assessment Platform**  
**سامانه متن‌باز و دو‌زبانه آزمون آنلاین کارشناسی ارشد و تحلیل کارنامه کنکوری**

[English](#english) • [فارسی](#فارسی) • [Screenshots | تصاویر](#screenshots--تصاویر)

</div>

---

## Screenshots | تصاویر

| Home Page — Dark Mode (صفحه اصلی — حالت تاریک) | Home Page — Light Mode (صفحه اصلی — حالت روشن) |
| :---: | :---: |
| ![Porsino Home Page Dark Mode](./docs/screenshots/home-dark.png) | ![Porsino Home Page Light Mode](./docs/screenshots/home-light.png) |

### User Panel | پنل کاربری

|  Official & Custom Exam Arena | مرکز آزمون‌های ارشد |
| :---: | :---: |
| ![Porsino Official Exam Arena](./docs/screenshots/panel-exams.jpg) | ![Porsino Custom Exam Arena](./docs/screenshots/panel-exams-custom.png) |

**Question Bank & Filtering | بانک سوالات**

![Porsino Question Bank](./docs/screenshots/panel-questions.jpg)

**Grading Desk | میز کار تصحیح‌کننده**

![Porsino Grading Desk](./docs/screenshots/panel-grading.jpg)

**report-cards | کارنامه تحلیلی آزمون**

![Porsino Report Cards](./docs/screenshots/report-cards.png)

---

### Small Devices View | نمای موبایل

| :---: | :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/Mobile%20View/Dashboard.jpg" alt="Dashboard" width="140"> | <img src="./docs/screenshots/Mobile%20View/Exams.jpg" alt="Exams" width="140"> | <img src="./docs/screenshots/Mobile%20View/menu%20mobile.jpg" alt="Menu" width="140"> | <img src="./docs/screenshots/Mobile%20View/Mobile%20view.jpg" alt="Main" width="140"> | <img src="./docs/screenshots/Mobile%20View/report.jpg" alt="Report" width="140"> |

---

<a id="english"></a>

## English

Porsino is a full-stack web & PWA examination platform tailored for Iranian Master's Entrance Exams (**کنکور کارشناسی ارشد**) and structured academic testing. It features a NIST-aligned 5-role Matrix RBAC panel, real Gmail 6-digit OTP authentication & password reset, custom & official comprehensive exams, resilient `IndexedDB` + batched PostgreSQL draft synchronization, anti-cheat focus monitoring, question-group cohorts, pre-registration & notifications, an Archive & 7–14 day retention lifecycle, and analytical Konkoor negative-marking report cards.

### Key Features

* **Dual Exam Modes & Cohorts:**
  * **Custom Exam Builder:** Filter by academic field (`Field`), weighted subjects (`Subject`), topics (`Topic`), difficulty (`EASY` / `MEDIUM` / `HARD`), exam year, question count, and negative-marking ratio.
  * **Official Comprehensive Exams:** Pre-published timed exams tied to question groups (e.g., exam cohorts by year/date & field code), with **pre-registration** and instant **in-app notifications**.
* **Resilient Exam Sync & Anti-Cheat Arena:**
  * Server-enforced deadlines (`deadlineAt`), `IndexedDB` offline draft persistence, batched PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` (Last-Write-Wins), random reconnect jitter & exponential backoff, and `navigator.sendBeacon` flush on tab close.
  * Deduplicated tab-switch / window-blur telemetry recorded on candidate report cards.
* **Konkoor Negative-Marking Report Cards:**
  * Weighted and subject-by-subject percentage calculation (standard `3 wrong = 1 right` penalty, configurable).
  * Visual SVG charts (accuracy donut & subject performance bars), topic strength/weakness breakdown, printable layout, and detailed step-by-step solutions with score appeal modals.
* **Structured Question Bank, Designer & Archive (7–14 Day Retention):**
  * Cleanly split into **Question Bank** (`/questions`), **Question Designer** (`/questions/design` — full MCQ & Short-Answer authoring, JSON/CSV bulk import, and Fields/Codes/Subjects/Groups CRUD), and **Archive** (`/questions/archive`).
  * Multi-stage warning popups for Archive, Restore, and Permanent Physical Delete.
  * **RBAC Deletion Policy:** Non-admin designers cannot physically delete active records—they must archive first (`7–14` day retention). Both designers and admins see who archived each item and its auto-purge countdown; expired unreferenced records are automatically purged by a background job.
* **NIST-Aligned 5-Role Matrix RBAC:**
  * `ADMIN`, `QUESTION_DESIGNER`, `GRADER` (with Separation of Duties), `STUDENT`, and `SUPPORT`, with field-level scoping and a dynamic Page/Menu + Action Permission Matrix UI.
* **Security & Real Gmail 6-Digit OTP:**
  * `HttpOnly` JWT cookie sessions with `tokenVersion` revocation, `helmet`, `zod` validation, `express-rate-limit`, account lockout, and `SecurityAuditLog`.
  * Real Gmail SMTP 6-digit OTP login & password reset (`crypto.randomInt` + HMAC-SHA256 verification).
* **Modernized Liquid Glass UI (FA/EN + Dark/Light + PWA):**
  * Responsive mobile-first Liquid Glass design using `Vazirmatn` (RTL Persian) and `Inter` (LTR English), Dark & Light theme switching, and Progressive Web App support.

### Tech Stack

* **Frontend:** React 19, Vite 8, Tailwind CSS v4, i18next, Lucide Icons, Vitest
* **Backend:** Node.js, Express 5, Prisma ORM 6, Zod, Nodemailer, Helmet
* **Database:** PostgreSQL 18

### Installation & Setup

#### 1. Clone & Install Dependencies

```bash
git clone git@github.com:AlirezaQasim/Porsino.git
cd Porsino

npm install
npm --prefix Backend install
npm --prefix Frontend install
```

#### 2. Configure Environment Variables

Create `Backend/.env` from `Backend/.env.example`:

```bash
cp Backend/.env.example Backend/.env
```

Set your PostgreSQL connection string (`DATABASE_URL`), a strong random `JWT_SECRET`, optionally `ARCHIVE_RETENTION_DAYS` (`7`–`14`, default `14`), and (for real 6-digit Gmail OTP emails) `GMAIL_USER` + `GMAIL_APP_PASSWORD`.

#### 3. Deploy Migrations & Seed Data

```bash
cd Backend
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
```

#### 4. Run in Development

From the repository root:

```bash
npm run dev
```

* Frontend runs on `http://localhost:3000` (proxies `/api` to Backend)
* Backend API runs on `http://localhost:4000`

### Tests & Production Build

```bash
# Backend unit & API tests
npm --prefix Backend test

# Frontend Vitest suite & Vite production build
npm --prefix Frontend test
npm --prefix Frontend run build
```

---

<a id="فارسی"></a>

<div dir="rtl">

## فارسی

**پرسینو (Porsino)** یک سامانه متن‌باز و دو‌زبانه (فارسی/انگلیسی) مبتنی بر وب و PWA برای برگزاری **آزمون‌های کارشناسی ارشد** و ارزیابی تحلیلی داوطلبان است. این پروژه شامل پنل نقش‌محور (RBAC) مطابق استاندارد NIST، ورود واقعی و بازیابی رمز با **کد ۶ رقمی جیمیل**، آزمون‌های جامع و شخصی‌سازی‌شده، همگام‌سازی مقاوم پاسخ‌ها با `IndexedDB` و PostgreSQL، مدیریت گروه‌ها و کد رشته‌ها، پیش‌ثبت‌نام و اعلان‌ها، سیستم **آرشیو با دوره نگهداری ۷ تا ۱۴ روزه** و کارنامه دقیق با تاثیر نمره منفی کنکور است.

### امکانات کلیدی

* **دو حالت آزمون و گروه‌بندی دوره‌ها:**
  * **سازنده آزمون شخصی:** فیلتر بر اساس رشته، دروس ضریب‌دار، مباحث، سطح دشواری (آسان / متوسط / سخت)، سال کنکور، تعداد سوال و نسبت نمره منفی.
  * **آزمون‌های جامع و رسمی:** تعریف آزمون بر اساس گروه سوال/دوره و کد رشته، همراه با **پیش‌ثبت‌نام** و **اعلان‌های درون‌برنامه‌ای**.
* **ذخیره‌سازی مقاوم پاسخ‌ها و پایش ضدتقلب:**
  * تایمر سمت سرور (`deadlineAt`)، ذخیره آفلاین پاسخ‌ها در `IndexedDB` و همگام‌سازی دسته‌ای در PostgreSQL با الگوی `INSERT ... ON CONFLICT DO UPDATE` (آخرین نوشتن برنده است / Last-Write-Wins)، تاخیر تصادفی (Jitter) و Backoff نمایی در اتصال مجدد و ارسال نهایی با `sendBeacon`.
  * ثبت دقیق خروج از تب و پنجره آزمون (با حذف شمارش دوگانه) در کارنامه داوطلب.
* **کارنامه تحلیلی کنکوری:**
  * محاسبه درصد خام و با تاثیر نمره منفی (استاندارد `۳ غلط = ۱ درست`، قابل تنظیم) به تفکیک درس و ضریب.
  * نمودارهای SVG دایره‌ای و میله‌ای، شناسایی مباحث قوی و نیازمند تمرین، نسخه قابل چاپ، پاسخنامه تشریحی و ثبت اعتراض علمی با مودال شیشه‌ای.
* **ساختار تفکیک‌شده بانک سوالات، طراحی سوال و آرشیو (۷ تا ۱۴ روز):**
  * تفکیک تمیز منوی سایدبار به سه بخش: **بانک سوالات** (`/questions` با فیلتر کامل، دکمه پاک کردن فیلترها و نمای دسته‌بندی‌شده)، **طراحی سوال** (`/questions/design` با ویرایش سوال چهارگزینه‌ای/تشریحی، ایمپورت JSON/CSV و مدیریت کامل رشته‌ها، کد رشته‌ها، دروس و گروه‌ها)، و **آرشیو** (`/questions/archive`).
  * **پنجره‌های هشدار چندمرحله‌ای** برای آرشیو، بازیابی و حذف فیزیکی.
  * **محدودیت امنیتی حذف فیزیکی:** کاربران غیرمدیر (مثل طراح سوال) امکان حذف فیزیکی مستقیم ندارند و ابتدا باید مورد را آرشیو کنند. نام شخص آرشیوکننده، تاریخ آرشیو و شمارش معکوس حذف خودکار (`۷` تا `۱۴` روز) برای طراح و مدیر قابل مشاهده است و موارد منقضی‌شده بدون سابقه آزمون به‌صورت خودکار از دیتابیس حذف می‌شوند.
* **کنترل دسترسی نقش‌محور (NIST RBAC):**
  * ۵ نقش استاندارد **مدیر سامانه (`ADMIN`)**، **طراح سوال (`QUESTION_DESIGNER`)**، **تصحیح‌کننده (`GRADER`)**، **دانشجو (`STUDENT`)** و **پشتیبانی (`SUPPORT`)** همراه با محدودسازی دسترسی به رشته (Field Scope)، تفکیک وظایف (SoD) و ماتریس پویای منوها و مجوزها.
* **امنیت و ورود با کد ۶ رقمی جیمیل:**
  * نشست امن مبتنی بر کوکی `HttpOnly` JWT با امکان ابطال نشست (`tokenVersion`)، `helmet`، اعتبارسنجی `zod`، محدودکننده نرخ درخواست (`express-rate-limit`)، قفل موقت حساب و لاگ ممیزی امنیتی (`SecurityAuditLog`).
  * ارسال واقعی کد ۶ رقمی ورود و بازیابی رمز از طریق SMTP جیمیل.
* **رابط کاربری شیشه‌ای (Liquid Glass) و PWA:**
  * طراحی واکنش‌گرا و مدرن برای موبایل و دسکتاپ با فونت‌های `Vazirmatn` (راست‌به‌چپ فارسی) و `Inter` (چپ‌به‌راست انگلیسی)، تم روشن/تاریک و قابلیت نصب به‌عنوان وب‌اپلیکیشن (PWA).

### فناوری‌های استفاده‌شده

* **فرانت‌اند:** React 19، Vite 8، Tailwind CSS v4، i18next، Lucide Icons، Vitest
* **بک‌اند:** Node.js، Express 5، Prisma ORM 6، Zod، Nodemailer، Helmet
* **دیتابیس:** PostgreSQL 18

### نصب و راه‌اندازی

#### ۱. کلون مخزن و نصب وابستگی‌ها

```bash
git clone git@github.com:AlirezaQasim/Porsino.git
cd Porsino

npm install
npm --prefix Backend install
npm --prefix Frontend install
```

#### ۲. تنظیم متغیرهای محیطی

فایل `Backend/.env` را از روی `Backend/.env.example` بسازید:

```bash
cp Backend/.env.example Backend/.env
```

مقادیر `DATABASE_URL` (اتصال PostgreSQL)، `JWT_SECRET` (کلید تصادفی قوی)، در صورت نیاز `ARCHIVE_RETENTION_DAYS` (بازه `7` تا `14`، پیش‌فرض `14`) و برای ارسال واقعی ایمیل کد ۶ رقمی، `GMAIL_USER` و `GMAIL_APP_PASSWORD` را تنظیم کنید.

#### ۳. اجرای Migrationها و داده‌های اولیه

```bash
cd Backend
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
```

#### ۴. اجرا در محیط توسعه

از ریشه پروژه:

```bash
npm run dev
```

* فرانت‌اند روی `http://localhost:3000` (با پروکسی خودکار `/api` به بک‌اند)
* بک‌اند روی `http://localhost:4000`

### تست و بیلد تولید

```bash
# تست‌های بک‌اند
npm --prefix Backend test

# تست‌های فرانت‌اند و بیلد Vite
npm --prefix Frontend test
npm --prefix Frontend run build
```

</div>
