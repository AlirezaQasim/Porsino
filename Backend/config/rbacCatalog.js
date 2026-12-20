/**
 * NIST-aligned RBAC catalog for Online Examination Platform (5 core roles).
 * Reference pattern inspired by Jaino's dynamic Page/Menu + Action Permission Matrix.
 */

const BASE_ROLES = [
  {
    code: 'ADMIN',
    nameFa: 'مدیر سامانه',
    nameEn: 'System Admin',
    descriptionFa: 'مدیریت کامل کاربران، نقش‌ها، ماتریس دسترسی، تنظیمات و لاگ‌های امنیتی.',
    descriptionEn: 'Full platform governance over users, roles, RBAC matrix, settings, and security logs.',
    isSystem: true,
  },
  {
    code: 'QUESTION_DESIGNER',
    nameFa: 'طراح سوال',
    nameEn: 'Question Designer',
    descriptionFa: 'طراحی، ویرایش، دسته‌بندی سوالات، ایمپورت گروهی و ساخت آزمون‌های جامع.',
    descriptionEn: 'Authoring, organizing, bulk-importing questions, and publishing official comprehensive exams.',
    isSystem: true,
  },
  {
    code: 'GRADER',
    nameFa: 'تصحیح‌کننده',
    nameEn: 'Exam Grader',
    descriptionFa: 'بازبینی و تصحیح سوالات تشریحی و بررسی اعتراضات علمی کارنامه.',
    descriptionEn: 'Evaluating short-answer submissions, reviewing score appeals, and finalizing grades.',
    isSystem: true,
  },
  {
    code: 'STUDENT',
    nameFa: 'دانشجو',
    nameEn: 'Student',
    descriptionFa: 'ساخت آزمون شخصی، شرکت در آزمون‌های جامع، مشاهده کارنامه تحلیلی و ثبت تیکت.',
    descriptionEn: 'Taking official/custom exams, viewing Konkoor analytics report cards, and filing tickets.',
    isSystem: true,
  },
  {
    code: 'SUPPORT',
    nameFa: 'پشتیبانی',
    nameEn: 'Support Agent',
    descriptionFa: 'پاسخگویی به تیکت‌ها، پایش وضعیت سشن‌های آزمون و رفع قفل/اشکال حساب کاربران.',
    descriptionEn: 'Resolving support tickets, monitoring active exam sessions, and assisting user accounts.',
    isSystem: true,
  },
];

const perm = (moduleName, action, labelFa, labelEn, descriptionFa, descriptionEn, riskLevel = 1, sortOrder = 0) => ({
  key: `${moduleName}.${action}`,
  module: moduleName,
  action,
  labelFa,
  labelEn,
  descriptionFa,
  descriptionEn,
  riskLevel,
  sortOrder,
});

const PERMISSION_CATALOG = [
  perm('dashboard', 'view', 'مشاهده داشبورد', 'View Dashboard', 'مشاهده خلاصه وضعیت متناسب با نقش', 'View role-appropriate overview metrics', 1, 10),

  perm('exams', 'take', 'شرکت در آزمون', 'Take Exams', 'شروع، پاسخگویی و ثبت آزمون‌های جامع و شخصی', 'Start, answer, and submit official or custom exams', 1, 20),
  perm('exams', 'results_own', 'مشاهده کارنامه شخصی', 'View Own Report Cards', 'مشاهده کارنامه، نمودار و پاسخ تشریحی آزمون‌های خود', 'View personal report cards, charts, and answer keys', 1, 21),
  perm('exams', 'create', 'ساخت آزمون جامع', 'Create Official Exams', 'تعریف و انتشار آزمون‌های جامع ارشد', 'Create and publish official comprehensive exams', 2, 22),
  perm('exams', 'manage', 'مدیریت آزمون‌ها', 'Manage Exams', 'ویرایش یا لغو انتشار آزمون‌های جامع', 'Edit or unpublish official exams', 3, 23),

  perm('questions', 'view', 'مشاهده بانک سوال', 'View Question Bank', 'مشاهده و جستجوی سوالات بانک سوال', 'Browse and filter the question bank', 1, 30),
  perm('questions', 'create', 'ایجاد سوال', 'Create Questions', 'افزودن سوال جدید به بانک سوال', 'Add new questions to the bank', 2, 31),
  perm('questions', 'update', 'ویرایش سوال', 'Update Questions', 'ویرایش متن، گزینه‌ها و پاسخ تشریحی', 'Edit question wording, options, and explanations', 2, 32),
  perm('questions', 'delete', 'بایگانی/حذف سوال', 'Archive/Delete Questions', 'بایگانی یا حذف سوالات بلااستفاده', 'Archive or delete unused questions', 3, 33),
  perm('questions', 'import', 'ایمپورت گروهی سوال', 'Bulk Import Questions', 'ورود دسته‌جمعی سوالات با JSON/CSV', 'Bulk import questions via JSON/CSV', 3, 34),

  perm('grading', 'view_queue', 'مشاهده صف تصحیح', 'View Grading Queue', 'مشاهده آزمون‌های در انتظار تصحیح یا بازبینی', 'Inspect submissions awaiting manual grading or review', 1, 40),
  perm('grading', 'grade', 'ثبت نمره و بازخورد', 'Grade Submissions', 'نمره‌دهی به سوالات تشریحی و ثبت نظر تصحیح‌کننده', 'Score short-answer items and record grader feedback', 3, 41),
  perm('grading', 'publish', 'نهایی‌سازی کارنامه', 'Finalize Report Cards', 'تایید و انتشار نمره نهایی کارنامه', 'Finalize and publish reviewed attempt scores', 3, 42),

  perm('tickets', 'create', 'ثبت تیکت و اعتراض', 'Create Tickets', 'ثبت تیکت پشتیبانی یا اعتراض به سوال/کارنامه', 'Submit technical tickets or question/score appeals', 1, 50),
  perm('tickets', 'view_own', 'مشاهده تیکت‌های خود', 'View Own Tickets', 'مشاهده و پاسخ به تیکت‌های ثبت‌شده خود', 'Read and reply to personal support tickets', 1, 51),
  perm('tickets', 'view_all', 'مشاهده همه تیکت‌ها', 'View All Tickets', 'مشاهده صف تیکت‌های کاربران سامانه', 'View the platform-wide support queue', 2, 52),
  perm('tickets', 'reply', 'پاسخگویی به تیکت', 'Reply to Tickets', 'ارسال پاسخ رسمی یا یادداشت داخلی روی تیکت‌ها', 'Reply publicly or post internal notes on tickets', 2, 53),
  perm('tickets', 'resolve', 'تغییر وضعیت تیکت', 'Resolve/Close Tickets', 'تغییر وضعیت تیکت به بررسی‌شده یا بسته‌شده', 'Transition ticket workflow status', 2, 54),

  perm('sessions', 'monitor', 'پایش جلسات آزمون', 'Monitor Active Sessions', 'مشاهده وضعیت زمان، رخداد خروج تب و کمک فنی جلسه آزمون', 'Inspect active exam attempt telemetry for support', 2, 60),

  perm('users', 'view', 'مشاهده کاربران', 'View Users', 'مشاهده فهرست و وضعیت حساب کاربران', 'List user accounts and status', 2, 70),
  perm('users', 'manage_status', 'مدیریت وضعیت کاربر', 'Manage User Status', 'فعال‌سازی، تعلیق یا رفع قفل حساب کاربران', 'Activate, suspend, or unlock user accounts', 3, 71),
  perm('users', 'roles_assign', 'تخصیص نقش به کاربر', 'Assign User Roles', 'افزودن یا حذف نقش‌های کاربری', 'Assign or revoke roles on user accounts', 4, 72),

  perm('roles', 'view', 'مشاهده نقش‌ها', 'View Roles', 'مشاهده نقش‌های سامانه و سفارشی', 'View system and custom roles', 2, 80),
  perm('roles', 'create', 'ایجاد نقش', 'Create Custom Roles', 'تعریف نقش جدید در سامانه', 'Create new custom roles', 4, 81),
  perm('roles', 'update', 'ویرایش نقش', 'Update Roles', 'ویرایش عنوان و وضعیت نقش‌های سفارشی', 'Update role metadata and active status', 4, 82),
  perm('roles', 'delete', 'حذف نقش', 'Delete Custom Roles', 'حذف نقش‌های سفارشی غیرسیستمی', 'Delete non-system custom roles', 4, 83),

  perm('rbac', 'view', 'مشاهده ماتریس دسترسی', 'View RBAC Matrix', 'مشاهده ماتریس صفحات و مجوزهای نقش‌ها', 'View page and action permissions matrix', 2, 90),
  perm('rbac', 'update', 'ویرایش ماتریس دسترسی', 'Update RBAC Matrix', 'تغییر دسترسی صفحات و عملیات هر نقش', 'Modify page and action permissions per role', 4, 91),

  perm('audit', 'view', 'مشاهده لاگ امنیتی', 'View Security Audit Logs', 'بررسی رخدادهای ورود، OTP و تغییرات RBAC', 'Review authentication, OTP, and RBAC audit logs', 3, 100),
];

const MENU_CATALOG = [
  { key: 'dashboard', route: '/dashboard', labelFa: 'داشبورد', labelEn: 'Dashboard', icon: 'LayoutDashboard', section: 'core', sortOrder: 10 },
  { key: 'exams', route: '/exams', labelFa: 'آزمون‌های ارشد', labelEn: 'Exam Arena', icon: 'FileCheck2', section: 'candidate', sortOrder: 20 },
  { key: 'report_cards', route: '/report-cards', labelFa: 'کارنامه‌ها', labelEn: 'Report Cards', icon: 'BarChart3', section: 'candidate', sortOrder: 30 },
  { key: 'questions', route: '/questions', labelFa: 'بانک سوال و طراحی', labelEn: 'Question Bank', icon: 'BookOpenCheck', section: 'authoring', sortOrder: 40 },
  { key: 'grading', route: '/grading', labelFa: 'میز تصحیح', labelEn: 'Grading Desk', icon: 'ClipboardCheck', section: 'authoring', sortOrder: 50 },
  { key: 'support', route: '/support', labelFa: 'پشتیبانی و تیکت', labelEn: 'Support & Appeals', icon: 'LifeBuoy', section: 'support', sortOrder: 60 },
  { key: 'admin_users', route: '/admin/users', labelFa: 'مدیریت کاربران', labelEn: 'Users Management', icon: 'Users', section: 'admin', sortOrder: 70 },
  { key: 'admin_monitoring', route: '/admin/monitoring', labelFa: 'پایش آزمون و حضور زنده', labelEn: 'Exam Monitoring & Live', icon: 'Activity', section: 'admin', sortOrder: 75 },
  { key: 'admin_rbac', route: '/admin/rbac', labelFa: 'ماتریس نقش و دسترسی', labelEn: 'RBAC Matrix', icon: 'ShieldCheck', section: 'admin', sortOrder: 80 },
  { key: 'admin_audit', route: '/admin/audit', labelFa: 'لاگ امنیتی', labelEn: 'Security Audit', icon: 'ScrollText', section: 'admin', sortOrder: 90 },
  { key: 'profile', route: '/profile', labelFa: 'پروفایل کاربری', labelEn: 'Profile', icon: 'UserCog', section: 'account', sortOrder: 100 },
];

const ROLE_PERMISSION_PRESETS = {
  ADMIN: PERMISSION_CATALOG.map((item) => item.key),
  QUESTION_DESIGNER: [
    'dashboard.view',
    'questions.view', 'questions.create', 'questions.update', 'questions.delete', 'questions.import',
    'exams.create', 'exams.manage',
    'tickets.create', 'tickets.view_own',
  ],
  GRADER: [
    'dashboard.view',
    'grading.view_queue', 'grading.grade', 'grading.publish',
    'tickets.view_all', 'tickets.reply', 'tickets.resolve',
  ],
  STUDENT: [
    'dashboard.view',
    'exams.take', 'exams.results_own',
    'tickets.create', 'tickets.view_own', 'tickets.reply',
  ],
  SUPPORT: [
    'dashboard.view',
    'users.view', 'users.manage_status',
    'sessions.monitor',
    'tickets.view_all', 'tickets.reply', 'tickets.resolve',
  ],
};

const ROLE_MENU_PRESETS = {
  ADMIN: MENU_CATALOG.map((item) => item.key),
  QUESTION_DESIGNER: ['dashboard', 'questions', 'support', 'profile'],
  GRADER: ['dashboard', 'grading', 'support', 'profile'],
  STUDENT: ['dashboard', 'exams', 'report_cards', 'support', 'profile'],
  SUPPORT: ['dashboard', 'support', 'admin_users', 'profile'],
};

module.exports = {
  BASE_ROLES,
  PERMISSION_CATALOG,
  MENU_CATALOG,
  ROLE_PERMISSION_PRESETS,
  ROLE_MENU_PRESETS,
};
