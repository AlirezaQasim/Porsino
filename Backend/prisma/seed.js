const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const {
  BASE_ROLES,
  PERMISSION_CATALOG,
  MENU_CATALOG,
  ROLE_PERMISSION_PRESETS,
  ROLE_MENU_PRESETS,
} = require('../config/rbacCatalog');

const prisma = new PrismaClient();

async function seedRbac() {
  for (const p of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: {
        module: p.module,
        action: p.action,
        labelFa: p.labelFa,
        labelEn: p.labelEn,
        descriptionFa: p.descriptionFa,
        descriptionEn: p.descriptionEn,
        riskLevel: p.riskLevel,
        sortOrder: p.sortOrder,
      },
      create: p,
    });
  }

  for (const m of MENU_CATALOG) {
    await prisma.menu.upsert({
      where: { key: m.key },
      update: {
        route: m.route,
        labelFa: m.labelFa,
        labelEn: m.labelEn,
        icon: m.icon,
        section: m.section,
        sortOrder: m.sortOrder,
        isActive: true,
      },
      create: m,
    });
  }

  const allPerms = await prisma.permission.findMany();
  const allMenus = await prisma.menu.findMany();
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));
  const menuByKey = new Map(allMenus.map((m) => [m.key, m.id]));

  const roleMap = new Map();

  for (const r of BASE_ROLES) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: {
        nameFa: r.nameFa,
        nameEn: r.nameEn,
        descriptionFa: r.descriptionFa,
        descriptionEn: r.descriptionEn,
        isSystem: true,
        isActive: true,
      },
      create: r,
    });
    roleMap.set(r.code, role);

    const permKeys = ROLE_PERMISSION_PRESETS[r.code] || [];
    const permIds = permKeys.map((k) => permByKey.get(k)).filter(Boolean);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (permIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
      });
    }

    const menuKeys = ROLE_MENU_PRESETS[r.code] || [];
    const menuIds = menuKeys.map((k) => menuByKey.get(k)).filter(Boolean);
    await prisma.roleMenu.deleteMany({ where: { roleId: role.id } });
    if (menuIds.length > 0) {
      await prisma.roleMenu.createMany({
        data: menuIds.map((menuId) => ({ roleId: role.id, menuId })),
      });
    }
  }

  return roleMap;
}

async function seedUsers(roleMap) {
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'Porsino@2026!';
  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(defaultPassword, salt);

  const operators = [
    {
      username: 'admin_porsino',
      email: 'admin@porsino.ir',
      fullName: 'مدیر سامانه پرسینو',
      roleCode: 'ADMIN',
    },
    {
      username: 'designer_ce',
      email: 'designer@porsino.ir',
      fullName: 'دکتر مریم کاظمی (طراح سوال)',
      roleCode: 'QUESTION_DESIGNER',
    },
    {
      username: 'grader_ce',
      email: 'grader@porsino.ir',
      fullName: 'مهندس سهراب رضایی (تصحیح‌کننده)',
      roleCode: 'GRADER',
    },
    {
      username: 'support_porsino',
      email: 'support@porsino.ir',
      fullName: 'سارا محمدی (پشتیبانی)',
      roleCode: 'SUPPORT',
    },
    {
      username: 'student_arshad',
      email: 'student@porsino.ir',
      fullName: 'امیرحسین کریمی (داوطلب ارشد)',
      roleCode: 'STUDENT',
    },
  ];

  const createdUsers = {};
  for (const op of operators) {
    const role = roleMap.get(op.roleCode);
    const user = await prisma.user.upsert({
      where: { email: op.email },
      update: { fullName: op.fullName, status: 'ACTIVE' },
      create: {
        username: op.username,
        email: op.email,
        fullName: op.fullName,
        password: hashedPassword,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
        preferredLang: 'fa',
      },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: { isActive: true },
      create: { userId: user.id, roleId: role.id, isActive: true },
    });

    createdUsers[op.roleCode] = user;
  }

  return { createdUsers, defaultPassword };
}

async function seedAcademicContent(designerUserId) {
  // 1. Computer Engineering (1277)
  const ceField = await prisma.field.upsert({
    where: { slug: 'computer-engineering' },
    update: {},
    create: {
      slug: 'computer-engineering',
      code: '1277',
      nameFa: 'مهندسی کامپیوتر (کد ۱۲۷۷)',
      nameEn: 'Computer Engineering (M.Sc. 1277)',
      descriptionFa: 'مجموعه امتحانی مهندسی کامپیوتر و فناوری اطلاعات کنکور کارشناسی ارشد',
      descriptionEn: 'National M.Sc. Entrance Exam curriculum for Computer Engineering & IT',
    },
  });

  // 2. Electrical Engineering (1252)
  const eeField = await prisma.field.upsert({
    where: { slug: 'electrical-engineering' },
    update: {},
    create: {
      slug: 'electrical-engineering',
      code: '1252',
      nameFa: 'مهندسی برق (کد ۱۲۵۲)',
      nameEn: 'Electrical Engineering (M.Sc. 1252)',
      descriptionFa: 'مجموعه امتحانی مهندسی برق کارشناسی ارشد',
      descriptionEn: 'National M.Sc. Entrance Exam curriculum for Electrical Engineering',
    },
  });

  // 3. Information Technology Engineering (1278)
  const itField = await prisma.field.upsert({
    where: { slug: 'information-technology' },
    update: {},
    create: {
      slug: 'information-technology',
      code: '1278',
      nameFa: 'مهندسی فناوری اطلاعات — IT (کد ۱۲۷۸)',
      nameEn: 'Information Technology Engineering — IT (M.Sc. 1278)',
      descriptionFa: 'مجموعه امتحانی مهندسی فناوری اطلاعات، امنیت و تجارت الکترونیک کارشناسی ارشد',
      descriptionEn: 'National M.Sc. Entrance Exam curriculum for IT Engineering',
    },
  });

  // Scope seeded non-admin operators & student to Computer Engineering (1277)
  await prisma.user.updateMany({
    where: { email: { in: ['student@porsino.ir'] } },
    data: { fieldId: ceField.id, specialty: 'مهندسی نرم‌افزار و هوش مصنوعی' },
  });
  await prisma.user.updateMany({
    where: { email: { in: ['designer@porsino.ir', 'grader@porsino.ir'] } },
    data: { fieldId: ceField.id, specialty: 'معماری و سیستم‌های کامپیوتری' },
  });

  async function upsertSubject(fieldId, data) {
    return prisma.subject.upsert({
      where: { fieldId_slug: { fieldId, slug: data.slug } },
      update: { nameFa: data.nameFa, nameEn: data.nameEn, coefficient: data.coefficient },
      create: { fieldId, ...data },
    });
  }

  async function upsertTopic(subjectId, slug, nameFa, nameEn) {
    return prisma.topic.upsert({
      where: { subjectId_slug: { subjectId, slug } },
      update: { nameFa, nameEn },
      create: { subjectId, slug, nameFa, nameEn },
    });
  }

  const dsSubj = await upsertSubject(ceField.id, {
    slug: 'data-structures-algorithms',
    nameFa: 'ساختمان داده‌ها و طراحی الگوریتم',
    nameEn: 'Data Structures & Algorithm Design',
    coefficient: 2,
    defaultQuestionCount: 15,
    sortOrder: 1,
  });
  const osSubj = await upsertSubject(ceField.id, {
    slug: 'operating-systems',
    nameFa: 'سیستم‌های عامل',
    nameEn: 'Operating Systems',
    coefficient: 2,
    defaultQuestionCount: 15,
    sortOrder: 2,
  });
  const archSubj = await upsertSubject(ceField.id, {
    slug: 'computer-architecture',
    nameFa: 'معماری کامپیوتر',
    nameEn: 'Computer Architecture',
    coefficient: 2,
    defaultQuestionCount: 15,
    sortOrder: 3,
  });
  const netSubj = await upsertSubject(ceField.id, {
    slug: 'computer-networks',
    nameFa: 'شبکه‌های کامپیوتری',
    nameEn: 'Computer Networks',
    coefficient: 1,
    defaultQuestionCount: 10,
    sortOrder: 4,
  });
  const mathSubj = await upsertSubject(ceField.id, {
    slug: 'discrete-math',
    nameFa: 'ریاضیات گسسته',
    nameEn: 'Discrete Mathematics',
    coefficient: 2,
    defaultQuestionCount: 10,
    sortOrder: 5,
  });

  const circSubj = await upsertSubject(eeField.id, {
    slug: 'electric-circuits',
    nameFa: 'مدارهای الکتریکی ۱ و ۲',
    nameEn: 'Electric Circuits I & II',
    coefficient: 2,
    defaultQuestionCount: 15,
    sortOrder: 1,
  });
  const sigSubj = await upsertSubject(eeField.id, {
    slug: 'signals-systems',
    nameFa: 'سیگنال‌ها و سیستم‌ها',
    nameEn: 'Signals & Systems',
    coefficient: 2,
    defaultQuestionCount: 15,
    sortOrder: 2,
  });

  const tBst = await upsertTopic(dsSubj.id, 'bst-heaps', 'درخت جستجوی دودویی و هرم‌ها', 'BST & Binary Heaps');
  const tRecurrence = await upsertTopic(dsSubj.id, 'recurrences-shortest-path', 'روابط بازگشتی و کوتاه‌ترین مسیر', 'Recurrences & Shortest Paths');
  const tCpu = await upsertTopic(osSubj.id, 'cpu-deadlock', 'زمان‌بندی پردازنده و بن‌بست', 'CPU Scheduling & Deadlock');
  const tMem = await upsertTopic(osSubj.id, 'virtual-memory', 'حافظه مجازی و صفحه‌بندی', 'Virtual Memory & Paging');
  const tCache = await upsertTopic(archSubj.id, 'cache-memory', 'حافظه نهان (Cache)', 'Cache Memory');
  const tPipe = await upsertTopic(archSubj.id, 'pipeline', 'پردازش خط لوله‌ای (Pipeline)', 'Instruction Pipelining');
  const tTcpIp = await upsertTopic(netSubj.id, 'tcp-subnetting', 'آدرس‌دهی IP و کنترل ازدحام TCP', 'IP Subnetting & TCP Congestion');
  const tGraph = await upsertTopic(mathSubj.id, 'graph-theory', 'نظریه گراف', 'Graph Theory');
  const tCirc = await upsertTopic(circSubj.id, 'delta-wye', 'تبدیل مثلث-ستاره و مدار معادل', 'Delta-Wye & Equivalent Circuits');
  const tSig = await upsertTopic(sigSubj.id, 'periodicity', 'تناوب سیگنال‌های پیوسته', 'Continuous-Time Periodicity');

  const existingQuestions = await prisma.question.count();
  if (existingQuestions === 0) {
    const realQuestions = [
      {
        fieldId: ceField.id,
        subjectId: dsSubj.id,
        topicId: tBst.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'فرض کنید یک درخت جستجوی دودویی (BST) روی n عدد حقیقی متمایز با ارتفاع O(log n) بدون اطلاعات اضافی (مانند اندازه زیردرخت) در گره‌ها داریم. چه تعداد از پرسمان‌های زیر را می‌توان در زمان O(log n) پاسخ داد؟\n۱) یافتن کوچک‌ترین عدد\n۲) محاسبه میانه (Median)\n۳) جستجوی عدد x\n۴) محاسبه رتبه (Rank) عدد x',
        textEn: 'Given a standard Binary Search Tree (BST) of n distinct keys with height O(log n) and no augmented subtree sizes, how many of the following queries can be answered in O(log n) time? 1) Find Minimum, 2) Find Median, 3) Search(x), 4) Rank(x).',
        optionA: 'صفر',
        optionB: '۳ مورد',
        optionC: '۲ مورد',
        optionD: '۱ مورد',
        optionAEn: '0',
        optionBEn: '3',
        optionCEn: '2',
        optionDEn: '1',
        correctOption: 'C',
        explanationFa: 'کوچک‌ترین عدد (حرکت به چپ‌ترین گره) و جستجوی عدد x در ارتفاع O(log n) انجام می‌شوند. اما محاسبه میانه و مرتبه (Rank) بدون ذخیره اندازه زیردرخت‌ها نیازمند پیمایش تا O(n) گره است. بنابراین ۲ پرسمان پاسخ درست است.',
        explanationEn: 'Minimum (leftmost path) and Search(x) take O(log n). Median and Rank(x) require subtree-size augmentation; otherwise they take O(n) in the worst case.',
        difficulty: 'MEDIUM',
        year: 1402,
        sourceRef: 'کنکور کارشناسی ارشد مهندسی کامپیوتر — ساختمان داده‌ها',
      },
      {
        fieldId: dsSubj.fieldId || ceField.id,
        subjectId: dsSubj.id,
        topicId: tBst.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'مرتبه زمانی ساخت یک هرم بیشینه (Max-Heap) از روی یک آرایه نامرتب n عضوی با روش پایین-به-بالا (الگوریتم فلوید / Build-Heap) کدام است؟',
        textEn: 'What is the tight worst-case time complexity of building a Max-Heap from an unsorted array of n elements using Floyd’s bottom-up Build-Heap algorithm?',
        optionA: 'Θ(n log n)',
        optionB: 'Θ(n)',
        optionC: 'Θ(log n)',
        optionD: 'Θ(n²)',
        optionAEn: 'Θ(n log n)',
        optionBEn: 'Θ(n)',
        optionCEn: 'Θ(log n)',
        optionDEn: 'Θ(n²)',
        correctOption: 'B',
        explanationFa: 'در روش پایین-به-بالا، نیمی از گره‌ها برگ هستند و هزینه ۰ دارند، یک‌چهارم ارتفاع ۱ دارند و در مجموع جمع سری ∑ (n / 2^(h+1)) · O(h) همگرا به Θ(n) می‌شود.',
        explanationEn: 'Since half the nodes are leaves (height 0) and exponentially fewer nodes exist at higher levels, the sum converges linearly to Θ(n).',
        difficulty: 'EASY',
        year: 1401,
        sourceRef: 'مرجع استاندارد CLRS / کنکور ارشد کامپیوتر',
      },
      {
        fieldId: ceField.id,
        subjectId: dsSubj.id,
        topicId: tRecurrence.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'پاسخ رابطه بازگشتی T(n) = 4T(n/2) + n² log n در حالت مجانبی کدام است؟',
        textEn: 'What is the asymptotic solution to the recurrence T(n) = 4T(n/2) + n² log n?',
        optionA: 'Θ(n²)',
        optionB: 'Θ(n² log n)',
        optionC: 'Θ(n² log² n)',
        optionD: 'Θ(n³)',
        optionAEn: 'Θ(n²)',
        optionBEn: 'Θ(n² log n)',
        optionCEn: 'Θ(n² log² n)',
        optionDEn: 'Θ(n³)',
        correctOption: 'C',
        explanationFa: 'طبق قضیه اصلی تعمیم‌یافته (Master Theorem Case 2)، n^(log_2 4) = n² است و f(n) = n² log^1 n پس k = 1 است؛ بنابراین T(n) = Θ(n² log^(k+1) n) = Θ(n² log² n).',
        explanationEn: 'With a = 4, b = 2, n^(log_b a) = n², and f(n) = Θ(n² log¹ n), Case 2 yields Θ(n² log² n).',
        difficulty: 'MEDIUM',
        year: 1403,
        sourceRef: 'کنکور ارشد مهندسی کامپیوتر — طراحی الگوریتم',
      },
      {
        fieldId: ceField.id,
        subjectId: dsSubj.id,
        topicId: tRecurrence.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'در یک گراف وزن‌دار جهت‌دار بدون دور منفی اما دارای برخی یال‌های با وزن منفی، کدام الگوریتم ممکن است کوتاه‌ترین مسیر را به اشتباه محاسبه کند؟',
        textEn: 'In a directed weighted graph containing negative-weight edges (but no negative cycles), which algorithm may produce incorrect shortest paths?',
        optionA: 'بلمن-فورد (Bellman-Ford)',
        optionB: 'فلوید-وارشال (Floyd-Warshall)',
        optionC: 'دایکسترا (Dijkstra)',
        optionD: 'جستجوی کوتاه‌ترین مسیر روی DAG با مرتب‌سازی توپولوژیک',
        optionAEn: 'Bellman-Ford',
        optionBEn: 'Floyd-Warshall',
        optionCEn: 'Dijkstra',
        optionDEn: 'DAG Shortest Path',
        correctOption: 'C',
        explanationFa: 'الگوریتم حریصانه دایکسترا فرض می‌کند با اضافه شدن یال، طول مسیر کاهش نمی‌یابد؛ در حضور یال منفی انتخاب گره با کمترین برچسب لزوماً بهینه نهایی نیست.',
        explanationEn: 'Dijkstra’s greedy assumption breaks with negative edges because a later path through a negative edge can yield a smaller distance after a vertex was finalized.',
        difficulty: 'EASY',
        year: 1400,
        sourceRef: 'کنکور کارشناسی ارشد فناوری اطلاعات — الگوریتم‌ها',
      },
      {
        fieldId: ceField.id,
        subjectId: archSubj.id,
        topicId: tCache.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'در یک سیستم با حافظه اصلی ۲²⁴ بایت و حافظه نهان (Cache) نگاشت مجموعه-انجمنی ۲-راهه به حجم ۱ مگابایت و اندازه هر بلوک ۸ بایت، طول میدان نشان (Tag) چند بیت است؟',
        textEn: 'A computer system has 2^24 bytes of main memory and a 1 MB 2-way set-associative cache with 8-byte blocks. How many bits are in the Tag field?',
        optionA: '۵ بیت',
        optionB: '۸ بیت',
        optionC: '۱۰ بیت',
        optionD: '۱۳ بیت',
        optionAEn: '5 bits',
        optionBEn: '8 bits',
        optionCEn: '10 bits',
        optionDEn: '13 bits',
        correctOption: 'A',
        explanationFa: 'کل آدرس ۲۴ بیت است. اندازه بلوک ۸=۲³ پس Offset برابر ۳ بیت است. تعداد بلوک‌های کش = 2²⁰ / 2³ = 2¹⁷ و به علت ۲-راهه بودن تعداد مجموعه‌ها 2¹⁷ / 2 = 2¹⁶ یعنی Index برابر ۱۶ بیت می‌شود. پس Tag = 24 - 16 - 3 = 5 بیت.',
        explanationEn: 'Address = 24 bits. Offset = log2(8) = 3 bits. Blocks = 2^20 / 8 = 2^17; Sets = 2^17 / 2 = 2^16 => Index = 16 bits. Tag = 24 - 16 - 3 = 5 bits.',
        difficulty: 'MEDIUM',
        year: 1402,
        sourceRef: 'کنکور ارشد مهندسی کامپیوتر — معماری کامپیوتر',
      },
      {
        fieldId: ceField.id,
        subjectId: archSubj.id,
        topicId: tPipe.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'یک پردازنده خط لوله‌ای دارای ۵ مرحله با تاخیرهای ۲، ۳، ۲، ۴ و ۱ نانوثانیه و بافرهای بین‌مرحله‌ای با تاخیر ۱ نانوثانیه است. زمان اجرای ۱۰۰ دستور بدون هیچ وقفه‌ای (Hazard-free) چند نانوثانیه است؟',
        textEn: 'A 5-stage pipeline has stage delays of 2, 3, 2, 4, and 1 ns with 1 ns inter-stage latch delay. What is the total time to execute 100 hazard-free instructions?',
        optionA: '۴۲۰ نانوثانیه',
        optionB: '۵۰۰ نانوثانیه',
        optionC: '۵۲۰ نانوثانیه',
        optionD: '۵۴۰ نانوثانیه',
        optionAEn: '420 ns',
        optionBEn: '500 ns',
        optionCEn: '520 ns',
        optionDEn: '540 ns',
        correctOption: 'C',
        explanationFa: 'دوره کلاک Tp = max(2,3,2,4,1) + 1 = 5 نانوثانیه است. کل زمان اجرا = [k + (N - 1)] × Tp = (5 + 99) × 5 = 104 × 5 = 520 نانوثانیه.',
        explanationEn: 'Clock period Tp = max(2,3,2,4,1) + 1 = 5 ns. Total time = (k + N - 1) * Tp = (5 + 99) * 5 = 520 ns.',
        difficulty: 'MEDIUM',
        year: 1401,
        sourceRef: 'کنکور ارشد مهندسی کامپیوتر — خط لوله',
      },
      {
        fieldId: ceField.id,
        subjectId: osSubj.id,
        topicId: tMem.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'در یک سیستم با فضای آدرس مجازی ۳۲ بیتی، اندازه هر صفحه ۴ کیلوبایت و اندازه هر ورودی جدول صفحه (PTE) برابر ۴ بایت است. اندازه یک جدول صفحه تک‌سطحی برای هر فرایند چقدر است؟',
        textEn: 'With a 32-bit virtual address space, 4 KB page size, and 4-byte page table entries, what is the size of a single-level page table per process?',
        optionA: '۱ مگابایت',
        optionB: '۲ مگابایت',
        optionC: '۴ مگابایت',
        optionD: '۸ مگابایت',
        optionAEn: '1 MB',
        optionBEn: '2 MB',
        optionCEn: '4 MB',
        optionDEn: '8 MB',
        correctOption: 'C',
        explanationFa: 'اندازه صفحه 4KB = 2¹² بایت است. پس تعداد صفحات مجازی = 2³² / 2¹² = 2²⁰ صفحه. ضرب در ۴ بایت برای هر ورودی برابر 4 × 2²⁰ بایت = ۴ مگابایت می‌شود.',
        explanationEn: '4 KB = 2^12 bytes -> 2^32 / 2^12 = 2^20 entries. At 4 bytes/entry, total size = 4 MB.',
        difficulty: 'EASY',
        year: 1402,
        sourceRef: 'کنکور ارشد مهندسی کامپیوتر — سیستم عامل',
      },
      {
        fieldId: ceField.id,
        subjectId: osSubj.id,
        topicId: tCpu.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'چهار فرایند هر یک حداکثر به ۳ واحد از یک نوع منبع مشترک نیاز دارند. حداقل چند واحد از این منبع لازم است تا سیستم هرگز دچار بن‌بست (Deadlock) نشود؟',
        textEn: 'Four processes each require a maximum of 3 instances of a single resource type. What is the minimum number of resource instances needed to guarantee freedom from deadlock?',
        optionA: '۸ واحد',
        optionB: '۹ واحد',
        optionC: '۱۲ واحد',
        optionD: '۱۰ واحد',
        optionAEn: '8 units',
        optionBEn: '9 units',
        optionCEn: '12 units',
        optionDEn: '10 units',
        correctOption: 'B',
        explanationFa: 'در بدترین حالت هر فرایند max_i - 1 = 2 واحد در اختیار دارد (مجموعاً ۸ واحد)؛ با وجود ۱ واحد اضافی حداقل یک فرایند می‌تواند به حداکثر نیاز خود برسد و آزاد شود. پس 4×(3-1) + 1 = 9.',
        explanationEn: 'Worst case without progress assigns (3-1)=2 units to each of the 4 processes (8 total); adding 1 extra guarantees at least one process finishes. Minimum = 9.',
        difficulty: 'EASY',
        year: 1401,
        sourceRef: 'کنکور ارشد مهندسی کامپیوتر — همگام‌سازی و بن‌بست',
      },
      {
        fieldId: ceField.id,
        subjectId: osSubj.id,
        topicId: tCpu.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'پدیده «اثر کاروان» (Convoy Effect) در زمان‌بندی پردازنده مشخصاً ویژگی کدام الگوریتم است؟',
        textEn: 'The Convoy Effect in CPU scheduling is characteristically associated with which algorithm?',
        optionA: 'FCFS (اولین ورود، اولین سرویس)',
        optionB: 'SRTF (کوتاه‌ترین زمان باقی‌مانده اول)',
        optionC: 'Round Robin با کوانتوم کوچک',
        optionD: 'زمان‌بندی چندصفی با اولویت ثابت',
        optionAEn: 'FCFS (First-Come, First-Served)',
        optionBEn: 'SRTF',
        optionCEn: 'Round Robin',
        optionDEn: 'Priority Scheduling',
        correctOption: 'A',
        explanationFa: 'در FCFS اگر یک فرایند CPU-bound با انفجار طولانی وارد پردازنده شود، تمام فرایندهای کوتاه و I/O-bound پشت سر آن معطل می‌مانند و بهره‌وری سیستم افت می‌کند.',
        explanationEn: 'In non-preemptive FCFS, short I/O-bound processes pile up behind a long CPU-bound process, reducing overall CPU and device utilization.',
        difficulty: 'EASY',
        year: 1400,
        sourceRef: 'مرجع Silberschatz / کنکور ارشد سیستم عامل',
      },
      {
        fieldId: ceField.id,
        subjectId: netSubj.id,
        topicId: tTcpIp.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'یک زیرشبکه IPv4 با پیشوند /۲۶ چند آدرس میزبان قابل استفاده (Usable Host IP) دارد؟',
        textEn: 'How many usable host IPv4 addresses exist in a /26 subnet?',
        optionA: '۶۴ آدرس',
        optionB: '۶۲ آدرس',
        optionC: '۳۰ آدرس',
        optionD: '۱۲۶ آدرس',
        optionAEn: '64',
        optionBEn: '62',
        optionCEn: '30',
        optionDEn: '126',
        correctOption: 'B',
        explanationFa: 'با پیشوند /۲۶، تعداد بیت‌های میزبان 32 - 26 = 6 بیت است. کل آدرس‌ها 2⁶ = 64 و با کسر آدرس شبکه و Broadcast برابر ۶۲ آدرس قابل استفاده است.',
        explanationEn: '32 - 26 = 6 host bits => 2^6 - 2 = 62 usable host addresses.',
        difficulty: 'EASY',
        year: 1402,
        sourceRef: 'کنکور ارشد مهندسی کامپیوتر و IT — شبکه‌های کامپیوتری',
      },
      {
        fieldId: ceField.id,
        subjectId: netSubj.id,
        topicId: tTcpIp.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'در الگوریتم TCP Reno هنگام دریافت ۳ تاییدیه تکراری (3 Duplicate ACKs)، مقدار پنجره ازدحام (cwnd) و آستانه شروع آهسته (ssthresh) چه تغییری می‌کنند؟',
        textEn: 'In TCP Reno, upon receiving 3 duplicate ACKs, how are cwnd and ssthresh updated?',
        optionA: 'ssthresh نصف می‌شود و cwnd به 1 MSS برمی‌گردد',
        optionB: 'ssthresh نصف می‌شود و cwnd وارد بازیابی سریع (حدود نصف قبلی + ۳ MSS) می‌شود',
        optionC: 'هر دو مقدار بدون تغییر دو برابر می‌شوند',
        optionD: 'فقط تایمر ارسال مجدد بدون تغییر cwnd ریست می‌شود',
        optionAEn: 'ssthresh halves and cwnd resets to 1 MSS',
        optionBEn: 'ssthresh halves and cwnd enters Fast Recovery (ssthresh + 3 MSS)',
        optionCEn: 'Both double',
        optionDEn: 'Only retransmission timer resets',
        correctOption: 'B',
        explanationFa: 'تفاوت اصلی TCP Reno با Tahoe در Fast Recovery پس از 3-Dup-ACK است: به جای سقوط cwnd به 1 MSS (که در Timeout رخ می‌دهد)، ssthresh به cwnd/2 کاهش یافته و cwnd در محدوده جدید حفظ می‌شود.',
        explanationEn: 'Unlike TCP Tahoe, TCP Reno triggers Fast Retransmit and Fast Recovery on 3 duplicate ACKs instead of dropping cwnd all the way down to 1 MSS.',
        difficulty: 'MEDIUM',
        year: 1403,
        sourceRef: 'کنکور ارشد کامپیوتر — شبکه‌های کامپیوتری (Kurose/Ross)',
      },
      {
        fieldId: ceField.id,
        subjectId: mathSubj.id,
        topicId: tGraph.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'یک گراف ساده ۳-منتظم (هر راس از درجه ۳) دارای ۱۵ یال است. تعداد رئوس این گراف کدام است؟',
        textEn: 'A simple 3-regular graph has 15 edges. How many vertices does it have?',
        optionA: '۵ راس',
        optionB: '۱۰ راس',
        optionC: '۱۲ راس',
        optionD: '۱۵ راس',
        optionAEn: '5',
        optionBEn: '10',
        optionCEn: '12',
        optionDEn: '15',
        correctOption: 'B',
        explanationFa: 'طبق لم دست‌دادن (Handshaking Lemma): مجموع درجات = 2|E| است. بنابراین 3|V| = 2 × 15 = 30 که نتیجه می‌دهد |V| = 10.',
        explanationEn: 'By the Handshaking Lemma, 3|V| = 2|E| = 30 => |V| = 10 vertices.',
        difficulty: 'EASY',
        year: 1401,
        sourceRef: 'کنکور ارشد کامپیوتر — ریاضیات گسسته',
      },
      {
        fieldId: ceField.id,
        subjectId: osSubj.id,
        topicId: tMem.id,
        createdById: designerUserId,
        type: 'SHORT_ANSWER',
        textFa: 'سوال تشریحی تحلیلی (جهت بررسی در میز تصحیح): پدیده Thrashing در حافظه مجازی چیست و مدل مجموعه کاری (Working-Set Model) چگونه از وقوع آن جلوگیری می‌کند؟',
        textEn: 'Analytical Question: Explain what Thrashing is in Virtual Memory and how Denning’s Working-Set Model prevents it.',
        sampleAnswerFa: 'پدیده Thrashing زمانی رخ می‌دهد که فرایندها مجموعاً فریم کافی برای نگهداری مجموعه کاری فعلی خود ندارند، نرخ Page Fault به شدت بالا می‌رود و سیستم عمده زمان خود را صرف Paging به دیسک می‌کند به جای اجرای دستورالعمل. مدل Working-Set با تعریف پنجره زمانی Δ، حداقل فریم مورد نیاز هر فرایند را برآورد کرده و اگر مجموع فریم‌های درخواستی از حافظه آزاد بیشتر باشد، یک فرایند را موقتاً به حالت تعلیق (Swap-out) می‌برد.',
        sampleAnswerEn: 'Thrashing occurs when processes lack enough physical frames for their active locality, causing excessive page faults and disk swapping while CPU utilization collapses. The Working-Set model estimates each process’s working set size over window Δ and suspends a process if total working-set demand exceeds available physical frames.',
        explanationFa: 'نکات کلیدی نمره‌دهی: ۱) تعریف صحیح Thrashing و افت شدید CPU Utilization به دلیل Page Fault مداوم (۰.۵ نمره)؛ ۲) توضیح پنجره Δ و سیاست جلوگیری با تخصیص متناسب یا Swap-out کردن فرایند اضافی (۰.۵ نمره).',
        explanationEn: 'Rubric: 0.5 for defining thrashing & CPU collapse due to excessive paging; 0.5 for explaining window Δ and suspending processes when total WSS exceeds available frames.',
        difficulty: 'HARD',
        year: 1403,
        sourceRef: 'سوال تشریحی تکمیلی سیستم‌عامل — ارزیابی مفهومی',
      },
      {
        fieldId: eeField.id,
        subjectId: circSubj.id,
        topicId: tCirc.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'سه مقاومت برابر ۶ اهم به صورت مثلث (Δ) به هم بسته شده‌اند. مقاومت هر شاخه در مدار ستاره (Y) معادل آن چند اهم است؟',
        textEn: 'Three equal 6 Ω resistors are connected in a balanced Delta (Δ) configuration. What is the resistance per branch in the equivalent Wye (Y) network?',
        optionA: '۱۸ اهم',
        optionB: '۶ اهم',
        optionC: '۳ اهم',
        optionD: '۲ اهم',
        optionAEn: '18 Ω',
        optionBEn: '6 Ω',
        optionCEn: '3 Ω',
        optionDEn: '2 Ω',
        correctOption: 'D',
        explanationFa: 'در شبکه متعادل تبدیل مثلث به ستاره، مقاومت هر بازوی ستاره یک‌سوم مقاومت بازوی مثلث است: R_Y = R_Δ / 3 = 6 / 3 = 2 اهم.',
        explanationEn: 'For a balanced Δ-to-Y conversion, R_Y = R_Δ / 3 = 6 / 3 = 2 Ω.',
        difficulty: 'EASY',
        year: 1402,
        sourceRef: 'کنکور ارشد مهندسی برق — مدارهای الکتریکی',
      },
      {
        fieldId: eeField.id,
        subjectId: sigSubj.id,
        topicId: tSig.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'دوره تناوب اصلی سیگنال پیوسته در زمان x(t) = cos(4πt) + sin(6πt) چند ثانیه است؟',
        textEn: 'What is the fundamental period of the continuous-time signal x(t) = cos(4πt) + sin(6πt)?',
        optionA: '۱/۶ ثانیه',
        optionB: '۱/۲ ثانیه',
        optionC: '۱ ثانیه',
        optionD: '۲ ثانیه',
        optionAEn: '1/6 s',
        optionBEn: '1/2 s',
        optionCEn: '1 s',
        optionDEn: '2 s',
        correctOption: 'C',
        explanationFa: 'دوره تناوب جمله اول T1 = 2π / 4π = 1/2 و دوره تناوب جمله دوم T2 = 2π / 6π = 1/3 است. کوچک‌ترین مضرب مشترک (LCM) دو کسر ۱/۲ و ۱/۳ برابر LCM(1,1) / GCD(2,3) = 1 ثانیه است.',
        explanationEn: 'T1 = 2π/(4π) = 1/2 s and T2 = 2π/(6π) = 1/3 s. LCM(1/2, 1/3) = 1 second.',
        difficulty: 'MEDIUM',
        year: 1403,
        sourceRef: 'کنکور ارشد مهندسی برق — سیگنال‌ها و سیستم‌ها',
      },
    ];

    for (const q of realQuestions) {
      await prisma.question.create({ data: q });
    }
  }

  // Ensure IT Engineering subject exists
  const itNetSubj = await upsertSubject(itField.id, {
    slug: 'it-networks-security',
    nameFa: 'شبکه‌های کامپیوتری و امنیت IT',
    nameEn: 'Computer Networks & IT Security',
    coefficient: 2,
    defaultQuestionCount: 15,
    sortOrder: 1,
  });

  // Seed Question Groups / Exam Cohorts (e.g., ۲۰ تیر ۱۴۰۳، ۲۰ تیر ۱۴۰۴، ارشد ۱۴۰۵ IT)
  const ceGroup1403 = await prisma.questionGroup.upsert({
    where: { slug: 'ce-1277-tir-1403' },
    update: {},
    create: {
      slug: 'ce-1277-tir-1403',
      fieldId: ceField.id,
      createdById: designerUserId,
      titleFa: 'آزمون ۲۰ تیر ۱۴۰۳ — مهندسی کامپیوتر (کد ۱۲۷۷)',
      titleEn: 'Exam 10 Jul 2024 (20 Tir 1403) — Computer Eng (1277)',
      descriptionFa: 'گروه سوالات دوره ۲۰ تیر ۱۴۰۳ برای مجموعه مهندسی کامپیوتر',
      descriptionEn: 'Question bank cohort for Computer Engineering (1277) — 20 Tir 1403',
      year: 1403,
      examDateLabelFa: '۲۰ تیر ۱۴۰۳',
      examDateLabelEn: '20 Tir 1403 (Jul 10, 2024)',
      examDate: new Date('2024-07-10T05:00:00.000Z'),
    },
  });

  const ceGroup1404 = await prisma.questionGroup.upsert({
    where: { slug: 'ce-1277-tir-1404' },
    update: {},
    create: {
      slug: 'ce-1277-tir-1404',
      fieldId: ceField.id,
      createdById: designerUserId,
      titleFa: 'آزمون ۲۰ تیر ۱۴۰۴ — مهندسی کامپیوتر (کد ۱۲۷۷)',
      titleEn: 'Exam 11 Jul 2025 (20 Tir 1404) — Computer Eng (1277)',
      descriptionFa: 'گروه سوالات دوره ۲۰ تیر ۱۴۰۴ برای مجموعه مهندسی کامپیوتر',
      descriptionEn: 'Question bank cohort for Computer Engineering (1277) — 20 Tir 1404',
      year: 1404,
      examDateLabelFa: '۲۰ تیر ۱۴۰۴',
      examDateLabelEn: '20 Tir 1404 (Jul 11, 2025)',
      examDate: new Date('2025-07-11T05:00:00.000Z'),
    },
  });

  const itGroup1405 = await prisma.questionGroup.upsert({
    where: { slug: 'it-1278-arshad-1405' },
    update: {},
    create: {
      slug: 'it-1278-arshad-1405',
      fieldId: itField.id,
      createdById: designerUserId,
      titleFa: 'آزمون ارشد ۱۴۰۵ — مهندسی IT (کد ۱۲۷۸)',
      titleEn: 'M.Sc. 1405 Exam — IT Engineering (1278)',
      descriptionFa: 'بانک سوالات اختصاصی کد رشته مهندسی فناوری اطلاعات (IT) سال ۱۴۰۵',
      descriptionEn: 'Dedicated question bank for IT Engineering (1278) — 1405',
      year: 1405,
      examDateLabelFa: '۲۰ تیر ۱۴۰۵',
      examDateLabelEn: '20 Tir 1405 (Jul 11, 2026)',
      examDate: new Date('2026-07-11T05:00:00.000Z'),
    },
  });

  const eeGroup1403 = await prisma.questionGroup.upsert({
    where: { slug: 'ee-1252-tir-1403' },
    update: {},
    create: {
      slug: 'ee-1252-tir-1403',
      fieldId: eeField.id,
      createdById: designerUserId,
      titleFa: 'آزمون ۲۰ تیر ۱۴۰۳ — مهندسی برق (کد ۱۲۵۲)',
      titleEn: 'Exam 10 Jul 2024 (20 Tir 1403) — Electrical Eng (1252)',
      descriptionFa: 'گروه سوالات دوره ۲۰ تیر ۱۴۰۳ برای مجموعه مهندسی برق',
      descriptionEn: 'Question bank cohort for Electrical Engineering (1252) — 20 Tir 1403',
      year: 1403,
      examDateLabelFa: '۲۰ تیر ۱۴۰۳',
      examDateLabelEn: '20 Tir 1403 (Jul 10, 2024)',
      examDate: new Date('2024-07-10T05:00:00.000Z'),
    },
  });

  // Assign existing ungrouped questions into their matching cohorts
  await prisma.question.updateMany({
    where: { fieldId: ceField.id, groupId: null, year: { lte: 1402 } },
    data: { groupId: ceGroup1403.id },
  });
  await prisma.question.updateMany({
    where: { fieldId: ceField.id, groupId: null, year: { gte: 1403 } },
    data: { groupId: ceGroup1404.id },
  });
  await prisma.question.updateMany({
    where: { fieldId: eeField.id, groupId: null },
    data: { groupId: eeGroup1403.id },
  });

  // Seed one authentic IT Engineering question for cohort 1405 if none exist
  const itQCount = await prisma.question.count({ where: { fieldId: itField.id } });
  if (itQCount === 0) {
    await prisma.question.create({
      data: {
        fieldId: itField.id,
        subjectId: itNetSubj.id,
        groupId: itGroup1405.id,
        createdById: designerUserId,
        type: 'MCQ',
        textFa: 'در پروتکل TLS 1.3، کدام ویژگی امنیتی به طور اجباری برقرار شده و پشتیبانی از آن نسبت به TLS 1.2 بازطراحی شده است؟',
        textEn: 'In TLS 1.3, which security property is mandatory across all key exchange cipher suites?',
        optionA: 'امکان استفاده از RSA استاتیک برای تبادل کلید',
        optionB: 'امنیت رو به جلو کامل (Perfect Forward Secrecy)',
        optionC: 'استفاده اجباری از الگوریتم RC4',
        optionD: 'ارسال گواهی سرور به صورت رمزنگاری‌نشده بدون احراز هویت',
        optionAEn: 'Static RSA key exchange',
        optionBEn: 'Perfect Forward Secrecy (PFS)',
        optionCEn: 'Mandatory RC4 stream cipher',
        optionDEn: 'Unauthenticated plaintext certificates',
        correctOption: 'B',
        explanationFa: 'در TLS 1.3 تبادل کلید RSA استاتیک حذف شده و تمام سوئیت‌های رمزنگاری از Diffie-Hellman موقت (ECDHE/DHE) استفاده می‌کنند تا Perfect Forward Secrecy به‌طور اجباری تضمین شود.',
        explanationEn: 'TLS 1.3 removed static RSA key transport and requires ephemeral Diffie-Hellman key exchange, guaranteeing Perfect Forward Secrecy.',
        difficulty: 'MEDIUM',
        year: 1405,
        sourceRef: 'مرجع امنیت شبکه — مجموعه مهندسی فناوری اطلاعات ۱۴۰۵',
      },
    });
  }

  const existingOfficial = await prisma.exam.count({ where: { mode: 'OFFICIAL' } });
  if (existingOfficial === 0) {
    const ceMcqs = await prisma.question.findMany({
      where: { fieldId: ceField.id, status: 'PUBLISHED' },
      orderBy: { id: 'asc' },
    });

    await prisma.exam.create({
      data: {
        titleFa: 'آزمون جامع شبیه‌ساز کنکور ارشد مهندسی کامپیوتر (کد ۱۲۷۷)',
        titleEn: 'M.Sc. Computer Engineering Comprehensive Mock Exam (Code 1277)',
        descriptionFa: 'شبیه‌ساز رسمی دروس اصلی ارشد کامپیوتر همراه با تاثیر منفی کنکوری (۳ غلط = ۱ درست) و کارنامه تفکیکی دروس و مباحث.',
        descriptionEn: 'Official curriculum comprehensive exam with negative marking (3:1 ratio) and per-subject report card analytics.',
        mode: 'OFFICIAL',
        fieldId: ceField.id,
        questionGroupId: ceGroup1403.id,
        createdById: designerUserId,
        durationMinutes: 30,
        negativeRatio: 3,
        isPublished: true,
        examDateLabelFa: '۲۰ تیر ۱۴۰۳',
        examDateLabelEn: '20 Tir 1403',
        preRegistrationOpen: true,
        examDate: new Date('2026-07-10T05:00:00.000Z'),
        questions: {
          create: ceMcqs.map((q, idx) => ({
            questionId: q.id,
            orderIndex: idx + 1,
            weight: 1,
          })),
        },
      },
    });

    const eeMcqs = await prisma.question.findMany({
      where: { fieldId: eeField.id, status: 'PUBLISHED' },
      orderBy: { id: 'asc' },
    });

    await prisma.exam.create({
      data: {
        titleFa: 'آزمون تخصصی مدار و سیگنال — ارشد مهندسی برق (کد ۱۲۵۲)',
        titleEn: 'M.Sc. Electrical Engineering Circuits & Signals Exam (Code 1252)',
        descriptionFa: 'آزمون استاندارد مبانی مدارهای الکتریکی و سیگنال‌ها با احتساب نمره منفی کنکور.',
        descriptionEn: 'Standard Circuits & Signals M.Sc. entrance practice exam with Konkoor negative marking.',
        mode: 'OFFICIAL',
        fieldId: eeField.id,
        questionGroupId: eeGroup1403.id,
        createdById: designerUserId,
        durationMinutes: 15,
        negativeRatio: 3,
        isPublished: true,
        examDateLabelFa: '۲۰ تیر ۱۴۰۳',
        examDateLabelEn: '20 Tir 1403',
        preRegistrationOpen: true,
        examDate: new Date('2026-07-10T05:00:00.000Z'),
        questions: {
          create: eeMcqs.map((q, idx) => ({
            questionId: q.id,
            orderIndex: idx + 1,
            weight: 1,
          })),
        },
      },
    });
  } else {
    // Link existing official exams to cohorts & enable pre-registration announcements idempotently
    await prisma.exam.updateMany({
      where: { mode: 'OFFICIAL', fieldId: ceField.id, questionGroupId: null },
      data: {
        questionGroupId: ceGroup1404.id,
        preRegistrationOpen: true,
        examDateLabelFa: '۲۰ تیر ۱۴۰۴',
        examDateLabelEn: '20 Tir 1404',
      },
    });
    await prisma.exam.updateMany({
      where: { mode: 'OFFICIAL', fieldId: eeField.id, questionGroupId: null },
      data: {
        questionGroupId: eeGroup1403.id,
        preRegistrationOpen: true,
        examDateLabelFa: '۲۰ تیر ۱۴۰۳',
        examDateLabelEn: '20 Tir 1403',
      },
    });
  }

  // Ensure an upcoming 1405 IT Engineering announcement exam exists
  const itExamExists = await prisma.exam.count({ where: { fieldId: itField.id, mode: 'OFFICIAL' } });
  if (itExamExists === 0) {
    const itQs = await prisma.question.findMany({ where: { groupId: itGroup1405.id, status: 'PUBLISHED' } });
    if (itQs.length > 0) {
      await prisma.exam.create({
        data: {
          titleFa: 'پیش‌ثبت‌نام آزمون ارشد ۱۴۰۵ — مهندسی IT (کد ۱۲۷۸)',
          titleEn: 'Pre-Registration: M.Sc. 1405 IT Engineering Exam (1278)',
          descriptionFa: 'آزمون پیش‌رو ویژه داوطلبان کد رشته مهندسی فناوری اطلاعات (IT) با اطلاع‌رسانی و پیش‌ثبت‌نام فعال.',
          descriptionEn: 'Upcoming M.Sc. IT Engineering exam open for pre-registration.',
          mode: 'OFFICIAL',
          fieldId: itField.id,
          questionGroupId: itGroup1405.id,
          createdById: designerUserId,
          durationMinutes: 20,
          negativeRatio: 3,
          isPublished: true,
          preRegistrationOpen: true,
          examDateLabelFa: '۲۰ تیر ۱۴۰۵',
          examDateLabelEn: '20 Tir 1405',
          examDate: new Date('2026-07-11T05:00:00.000Z'),
          registrationDeadline: new Date('2026-07-05T20:29:59.000Z'),
          questions: {
            create: itQs.map((q, idx) => ({ questionId: q.id, orderIndex: idx + 1, weight: 1 })),
          },
        },
      });
    }
  }
}

async function main() {
  const roleMap = await seedRbac();
  const { createdUsers, defaultPassword } = await seedUsers(roleMap);
  await seedAcademicContent(createdUsers.QUESTION_DESIGNER.id);

  console.log('Porsino real seed completed successfully.');
  console.log('Operator accounts (password: ' + defaultPassword + '):');
  console.log('  ADMIN:             admin@porsino.ir');
  console.log('  QUESTION_DESIGNER: designer@porsino.ir');
  console.log('  GRADER:            grader@porsino.ir');
  console.log('  SUPPORT:           support@porsino.ir');
  console.log('  STUDENT:           student@porsino.ir');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
