const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { evaluateAttempt } = require('../utils/scoring');
const { logAudit } = require('../utils/audit');
const { createNotification } = require('./notificationService');
const {
  computeRequiredPoolSize,
  computeRecommendedDuration,
  buildOptionOrderMap,
  mapDisplayToCanonical,
  mapCanonicalToDisplay,
  projectShuffledQuestionOptions,
  getEffectiveReleaseAt,
  isAnswerKeyReleased,
  selectBalancedQuestions,
  getAttemptQuestionIds,
} = require('../utils/examIntegrity');

async function expireOverdueAttempts(now = new Date()) {
  const overdue = await prisma.examAttempt.findMany({
    where: {
      status: 'IN_PROGRESS',
      deadlineAt: { lte: now },
    },
    select: { id: true },
    take: 100,
  });

  if (overdue.length === 0) return 0;

  let expiredCount = 0;
  for (const row of overdue) {
    try {
      await finalizeAttemptEvaluation(row.id, 'EXPIRED');
      expiredCount += 1;
    } catch {
      // Skip individual failures so monitoring endpoints stay available
    }
  }
  return expiredCount;
}

async function fetchPoolQuestions({ fieldId, questionGroupId = null, questionIds = null }) {
  const where = {
    fieldId: Number(fieldId),
    status: 'PUBLISHED',
    archivedAt: null,
  };
  if (Array.isArray(questionIds) && questionIds.length > 0) {
    where.id = { in: questionIds.map(Number) };
  } else if (questionGroupId) {
    where.groupId = Number(questionGroupId);
  }

  return prisma.question.findMany({
    where,
    orderBy: { id: 'asc' },
    select: {
      id: true,
      fieldId: true,
      subjectId: true,
      topicId: true,
      groupId: true,
      type: true,
      difficulty: true,
      year: true,
    },
  });
}

async function getOfficialPoolStats({ fieldId, groupId = null, makeupGroupId = null }, user = null) {
  const effectiveFieldId =
    user && !user.isAdmin && user.fieldId ? Number(user.fieldId) : Number(fieldId);
  if (!effectiveFieldId || Number.isNaN(effectiveFieldId)) {
    throw new AppError(400, 'INVALID_FIELD', 'Valid fieldId is required.');
  }

  const pool = await fetchPoolQuestions({
    fieldId: effectiveFieldId,
    questionGroupId: groupId ? Number(groupId) : null,
  });
  const mcqCount = pool.filter((q) => q.type === 'MCQ').length;
  const shortAnswerCount = pool.filter((q) => q.type === 'SHORT_ANSWER').length;

  let makeupPool = null;
  if (makeupGroupId) {
    const mPool = await fetchPoolQuestions({
      fieldId: effectiveFieldId,
      questionGroupId: Number(makeupGroupId),
    });
    makeupPool = {
      groupId: Number(makeupGroupId),
      totalPublished: mPool.length,
      mcqCount: mPool.filter((q) => q.type === 'MCQ').length,
      shortAnswerCount: mPool.filter((q) => q.type === 'SHORT_ANSWER').length,
    };
  }

  return {
    fieldId: effectiveFieldId,
    groupId: groupId ? Number(groupId) : null,
    totalPublished: pool.length,
    mcqCount,
    shortAnswerCount,
    makeupPool,
  };
}

async function assertOfficialPoolCapacity({
  fieldId,
  questionGroupId = null,
  questionIds = null,
  questionsPerCandidate,
  expectedCandidates,
  mcqCount = null,
  shortAnswerCount = null,
}) {
  const pool = await fetchPoolQuestions({ fieldId, questionGroupId, questionIds });
  const requiredPoolSize = computeRequiredPoolSize(questionsPerCandidate, expectedCandidates);

  if (pool.length < requiredPoolSize) {
    throw new AppError(
      400,
      'INSUFFICIENT_QUESTION_POOL',
      `Official exam requires at least ${requiredPoolSize} published questions (${questionsPerCandidate} per exam × ${expectedCandidates} candidates), but only ${pool.length} are available.`,
      {
        available: pool.length,
        required: requiredPoolSize,
        questionsPerCandidate,
        expectedCandidates,
      },
    );
  }

  const availableMcq = pool.filter((q) => q.type === 'MCQ').length;
  const availableShort = pool.filter((q) => q.type === 'SHORT_ANSWER').length;

  if (mcqCount !== null && mcqCount !== undefined && Number(mcqCount) > 0) {
    const requiredMcq = Number(mcqCount) * Number(expectedCandidates);
    if (availableMcq < requiredMcq) {
      throw new AppError(
        400,
        'INSUFFICIENT_MCQ_POOL',
        `Official exam requires at least ${requiredMcq} published MCQ questions (${mcqCount} × ${expectedCandidates}), but only ${availableMcq} are available.`,
        {
          available: availableMcq,
          required: requiredMcq,
          perCandidate: Number(mcqCount),
          expectedCandidates: Number(expectedCandidates),
        },
      );
    }
  }

  if (shortAnswerCount !== null && shortAnswerCount !== undefined && Number(shortAnswerCount) > 0) {
    const requiredShort = Number(shortAnswerCount) * Number(expectedCandidates);
    if (availableShort < requiredShort) {
      throw new AppError(
        400,
        'INSUFFICIENT_SHORT_POOL',
        `Official exam requires at least ${requiredShort} published short-answer questions (${shortAnswerCount} × ${expectedCandidates}), but only ${availableShort} are available.`,
        {
          available: availableShort,
          required: requiredShort,
          perCandidate: Number(shortAnswerCount),
          expectedCandidates: Number(expectedCandidates),
        },
      );
    }
  }

  return { pool, requiredPoolSize, availableMcq, availableShort };
}

async function listOfficialExams(user) {
  await expireOverdueAttempts();
  const canManage = user.isAdmin || user.permissions?.includes('exams.manage') || user.permissions?.includes('exams.create');
  const where = {
    mode: 'OFFICIAL',
    ...(canManage ? {} : { isPublished: true }),
    ...(!user.isAdmin && user.fieldId ? { fieldId: Number(user.fieldId) } : {}),
  };

  const now = new Date();
  const exams = await prisma.exam.findMany({
    where,
    orderBy: [{ examDate: 'asc' }, { createdAt: 'desc' }],
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: {
        select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true },
      },
      makeupGroup: {
        select: { id: true, titleFa: true, titleEn: true, year: true },
      },
      createdBy: { select: { id: true, username: true } },
      registrations: {
        where: { userId: user.id },
        select: { status: true, createdAt: true },
      },
      attempts: {
        where: { userId: user.id },
        orderBy: { startedAt: 'desc' },
        select: { id: true, status: true, isMakeup: true, deadlineAt: true },
      },
      makeupAuthorizations: {
        where: {
          userId: user.id,
          status: 'GRANTED',
          expiresAt: { gt: now },
        },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true, expiresAt: true, reason: true, makeupGroupId: true },
      },
      _count: {
        select: {
          questions: true,
          attempts: true,
          registrations: { where: { status: 'REGISTERED' } },
        },
      },
    },
  });

  // Precompute published pool count for dynamic pool exams (small count in typical usage)
  const result = [];
  for (const e of exams) {
    const pool = await fetchPoolQuestions({
      fieldId: e.fieldId,
      questionGroupId: e.questionGroupId,
    });
    const availablePoolCount =
      e.assemblyMode === 'FIXED' ? e._count.questions : pool.length;
    const perCandidate = e.questionsPerCandidate || e._count.questions || 1;
    const expected = e.expectedCandidates || 10;
    const requiredPoolSize = computeRequiredPoolSize(perCandidate, expected);
    const poolReady = availablePoolCount >= requiredPoolSize;

    const myInProgress = e.attempts.find(
      (a) => a.status === 'IN_PROGRESS' && new Date(a.deadlineAt) > now,
    );
    const myCompletedNonMakeup = e.attempts.filter(
      (a) => a.status !== 'IN_PROGRESS' && !a.isMakeup,
    );
    const myCompletedAll = e.attempts.filter((a) => a.status !== 'IN_PROGRESS');
    const activeMakeup = e.makeupAuthorizations?.[0] || null;
    const maxAttempts = e.maxAttempts || 1;
    const windowClosed = Boolean(e.closesAt && now > new Date(e.closesAt));
    const windowNotOpen = Boolean(e.opensAt && now < new Date(e.opensAt));
    const resultsLocked = !isAnswerKeyReleased(e, user, now.getTime());

    const canUseMakeup = Boolean(activeMakeup && !myInProgress);
    const canStartRegular =
      !myInProgress &&
      myCompletedNonMakeup.length < maxAttempts &&
      !windowClosed &&
      !windowNotOpen;

    result.push({
      id: e.id,
      titleFa: e.titleFa,
      titleEn: e.titleEn,
      descriptionFa: e.descriptionFa,
      descriptionEn: e.descriptionEn,
      field: e.field,
      questionGroup: e.questionGroup,
      makeupGroup: e.makeupGroup,
      makeupGroupId: e.makeupGroupId,
      createdBy: e.createdBy,
      assemblyMode: e.assemblyMode,
      questionsPerCandidate: perCandidate,
      expectedCandidates: expected,
      requiredPoolSize,
      availablePoolCount,
      poolReady,
      mcqCount: e.mcqCount,
      shortAnswerCount: e.shortAnswerCount,
      minutesPerMcq: e.minutesPerMcq,
      minutesPerShortAnswer: e.minutesPerShortAnswer,
      durationMinutes: e.durationMinutes,
      negativeRatio: e.negativeRatio,
      shuffleQuestions: e.shuffleQuestions,
      shuffleOptions: e.shuffleOptions,
      maxAttempts,
      isPublished: e.isPublished,
      examDate: e.examDate,
      examDateLabelFa: e.examDateLabelFa || e.questionGroup?.examDateLabelFa || null,
      examDateLabelEn: e.examDateLabelEn || e.questionGroup?.examDateLabelEn || null,
      opensAt: e.opensAt,
      closesAt: e.closesAt,
      resultsReleaseAt: getEffectiveReleaseAt(e),
      showAnswersAfterClose: e.showAnswersAfterClose,
      preRegistrationOpen: e.preRegistrationOpen,
      registrationDeadline: e.registrationDeadline,
      isRegistered: e.registrations?.[0]?.status === 'REGISTERED',
      registrationCount: e._count.registrations,
      questionCount: e.assemblyMode === 'DYNAMIC_POOL' ? perCandidate : e._count.questions,
      linkedQuestionCount: e._count.questions,
      attemptCount: e._count.attempts,
      createdAt: e.createdAt,
      myAttemptSummary: {
        inProgressAttemptId: myInProgress?.id || null,
        completedCount: myCompletedAll.length,
        nonMakeupCompletedCount: myCompletedNonMakeup.length,
        latestCompletedAttemptId: myCompletedAll[0]?.id || null,
        resultsLocked,
        windowNotOpen,
        windowClosed,
        canUseMakeup,
        canStart: Boolean(myInProgress || canUseMakeup || canStartRegular),
        activeMakeup: activeMakeup
          ? {
              id: activeMakeup.id,
              expiresAt: activeMakeup.expiresAt,
              makeupGroupId: activeMakeup.makeupGroupId,
            }
          : null,
      },
    });
  }

  return result;
}

async function getUpcomingAnnouncements(user) {
  const where = {
    mode: 'OFFICIAL',
    isPublished: true,
    preRegistrationOpen: true,
    ...(!user.isAdmin && user.fieldId ? { fieldId: Number(user.fieldId) } : {}),
  };

  const exams = await prisma.exam.findMany({
    where,
    orderBy: [{ examDate: 'asc' }, { createdAt: 'desc' }],
    take: 6,
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: {
        select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true },
      },
      registrations: {
        where: { userId: user.id },
        select: { status: true },
      },
      _count: {
        select: {
          questions: true,
          registrations: { where: { status: 'REGISTERED' } },
        },
      },
    },
  });

  return exams.map((e) => ({
    id: e.id,
    titleFa: e.titleFa,
    titleEn: e.titleEn,
    descriptionFa: e.descriptionFa,
    descriptionEn: e.descriptionEn,
    field: e.field,
    questionGroup: e.questionGroup,
    assemblyMode: e.assemblyMode,
    durationMinutes: e.durationMinutes,
    negativeRatio: e.negativeRatio,
    examDate: e.examDate,
    examDateLabelFa: e.examDateLabelFa || e.questionGroup?.examDateLabelFa || null,
    examDateLabelEn: e.examDateLabelEn || e.questionGroup?.examDateLabelEn || null,
    opensAt: e.opensAt,
    closesAt: e.closesAt,
    resultsReleaseAt: getEffectiveReleaseAt(e),
    registrationDeadline: e.registrationDeadline,
    questionCount: e.assemblyMode === 'DYNAMIC_POOL' ? e.questionsPerCandidate : e._count.questions,
    registrationCount: e._count.registrations,
    isRegistered: e.registrations?.[0]?.status === 'REGISTERED',
  }));
}

async function preRegisterForExam(examId, user, req) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: { select: { id: true, examDateLabelFa: true, examDateLabelEn: true, year: true } },
    },
  });

  if (!exam || exam.mode !== 'OFFICIAL' || !exam.isPublished) {
    throw new AppError(404, 'EXAM_NOT_AVAILABLE', 'Official exam not found.');
  }
  if (!exam.preRegistrationOpen) {
    throw new AppError(400, 'REGISTRATION_CLOSED', 'Pre-registration is not open for this exam.');
  }
  if (!user.isAdmin && user.fieldId && Number(user.fieldId) !== exam.fieldId) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'This exam belongs to a different academic field.');
  }

  const registration = await prisma.examRegistration.upsert({
    where: { examId_userId: { examId, userId: user.id } },
    update: {
      status: 'REGISTERED',
      fieldId: user.fieldId || exam.fieldId,
      specialty: user.specialty || null,
    },
    create: {
      examId,
      userId: user.id,
      fieldId: user.fieldId || exam.fieldId,
      specialty: user.specialty || null,
      status: 'REGISTERED',
    },
  });

  const dateFa = exam.examDateLabelFa || exam.questionGroup?.examDateLabelFa || 'به‌زودی';
  const dateEn = exam.examDateLabelEn || exam.questionGroup?.examDateLabelEn || 'Upcoming';

  await createNotification({
    userId: user.id,
    type: 'EXAM_PRE_REGISTERED',
    titleFa: 'پیش‌ثبت‌نام آزمون تایید شد',
    titleEn: 'Exam Pre-Registration Confirmed',
    bodyFa: `پیش‌ثبت‌نام شما برای «${exam.titleFa}» (${exam.field?.nameFa || ''}${exam.field?.code ? ` - کد ${exam.field.code}` : ''}) با تاریخ برگزاری ${dateFa} ثبت شد.`,
    bodyEn: `Your pre-registration for "${exam.titleEn}" (${exam.field?.nameEn || ''}) scheduled for ${dateEn} is confirmed.`,
    link: '/exams',
  });

  await logAudit({
    actorId: user.id,
    action: 'EXAM_PRE_REGISTERED',
    targetType: 'Exam',
    targetId: examId,
    req,
  });

  return registration;
}

async function cancelExamRegistration(examId, user, req) {
  const existing = await prisma.examRegistration.findUnique({
    where: { examId_userId: { examId, userId: user.id } },
    include: { exam: { select: { titleFa: true, titleEn: true } } },
  });

  if (!existing || existing.status === 'CANCELLED') {
    throw new AppError(404, 'REGISTRATION_NOT_FOUND', 'Active pre-registration not found.');
  }

  const updated = await prisma.examRegistration.update({
    where: { examId_userId: { examId, userId: user.id } },
    data: { status: 'CANCELLED' },
  });

  await createNotification({
    userId: user.id,
    type: 'EXAM_REGISTRATION_CANCELLED',
    titleFa: 'لغو پیش‌ثبت‌نام آزمون',
    titleEn: 'Exam Pre-Registration Cancelled',
    bodyFa: `پیش‌ثبت‌نام شما برای «${existing.exam.titleFa}» لغو شد.`,
    bodyEn: `Your pre-registration for "${existing.exam.titleEn}" has been cancelled.`,
    link: '/exams',
  });

  await logAudit({
    actorId: user.id,
    action: 'EXAM_REGISTRATION_CANCELLED',
    targetType: 'Exam',
    targetId: examId,
    req,
  });

  return updated;
}

async function createOfficialExam(data, actor, req) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;

  if (user && !user.isAdmin && user.fieldId && Number(data.fieldId) !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only create official exams for your assigned field.');
  }

  if (data.questionGroupId) {
    const group = await prisma.questionGroup.findUnique({
      where: { id: data.questionGroupId },
      select: { id: true, fieldId: true, archivedAt: true },
    });
    if (!group || group.archivedAt) {
      throw new AppError(404, 'GROUP_NOT_FOUND', 'Question group not found.');
    }
    if (group.fieldId !== Number(data.fieldId)) {
      throw new AppError(400, 'GROUP_FIELD_MISMATCH', 'Question group does not belong to the exam field.');
    }
  }

  if (data.makeupGroupId) {
    const mGroup = await prisma.questionGroup.findUnique({
      where: { id: data.makeupGroupId },
      select: { id: true, fieldId: true, archivedAt: true },
    });
    if (!mGroup || mGroup.archivedAt) {
      throw new AppError(404, 'GROUP_NOT_FOUND', 'Makeup question group not found.');
    }
    if (mGroup.fieldId !== Number(data.fieldId)) {
      throw new AppError(400, 'GROUP_FIELD_MISMATCH', 'Makeup question group does not belong to the exam field.');
    }
  }

  const assemblyMode = data.assemblyMode || 'DYNAMIC_POOL';
  const expectedCandidates = Math.max(1, Number(data.expectedCandidates || 10));
  const explicitMcq = data.mcqCount !== undefined && data.mcqCount !== null ? Number(data.mcqCount) : null;
  const explicitShort =
    data.shortAnswerCount !== undefined && data.shortAnswerCount !== null ? Number(data.shortAnswerCount) : null;
  const splitSum = (explicitMcq || 0) + (explicitShort || 0);

  const pool = await fetchPoolQuestions({
    fieldId: data.fieldId,
    questionGroupId: data.questionGroupId || null,
    questionIds: data.questionIds && data.questionIds.length > 0 ? data.questionIds : null,
  });

  const questionsPerCandidate =
    splitSum > 0
      ? splitSum
      : Math.max(
          1,
          Number(data.questionsPerCandidate) ||
            (assemblyMode === 'FIXED' ? Math.max(1, pool.length) : 10),
        );

  const minutesPerMcq = Number(data.minutesPerMcq || 1.5);
  const minutesPerShortAnswer = Number(data.minutesPerShortAnswer || 5);
  const recommendedDuration = computeRecommendedDuration({
    mcqCount: explicitMcq !== null ? explicitMcq : questionsPerCandidate,
    shortAnswerCount: explicitShort !== null ? explicitShort : 0,
    minutesPerMcq,
    minutesPerShortAnswer,
  });
  const durationMinutes = data.durationMinutes ? Number(data.durationMinutes) : recommendedDuration;

  // Enforce strict Official Exam pool capacity rule when publishing
  if (data.isPublished) {
    await assertOfficialPoolCapacity({
      fieldId: data.fieldId,
      questionGroupId: data.questionGroupId || null,
      questionIds: data.questionIds && data.questionIds.length > 0 ? data.questionIds : null,
      questionsPerCandidate,
      expectedCandidates,
      mcqCount: explicitMcq,
      shortAnswerCount: explicitShort,
    });
  } else if ((assemblyMode === 'FIXED' || (data.questionIds && data.questionIds.length > 0)) && pool.length === 0) {
    throw new AppError(400, 'NO_VALID_QUESTIONS', 'No published questions matched the selected IDs or question group.');
  }

  const closesAt = data.closesAt ? new Date(data.closesAt) : null;
  const resultsReleaseAt = data.resultsReleaseAt ? new Date(data.resultsReleaseAt) : closesAt;

  const exam = await prisma.exam.create({
    data: {
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      descriptionFa: data.descriptionFa || null,
      descriptionEn: data.descriptionEn || null,
      mode: 'OFFICIAL',
      assemblyMode,
      fieldId: Number(data.fieldId),
      questionGroupId: data.questionGroupId || null,
      makeupGroupId: data.makeupGroupId || null,
      createdById: actorId,
      questionsPerCandidate,
      expectedCandidates,
      mcqCount: explicitMcq,
      shortAnswerCount: explicitShort,
      minutesPerMcq,
      minutesPerShortAnswer,
      durationMinutes,
      negativeRatio: data.negativeRatio ?? 3,
      shuffleQuestions: data.shuffleQuestions !== false,
      shuffleOptions: data.shuffleOptions !== false,
      maxAttempts: data.maxAttempts || 1,
      isPublished: Boolean(data.isPublished),
      examDate: data.examDate ? new Date(data.examDate) : null,
      examDateLabelFa: data.examDateLabelFa || null,
      examDateLabelEn: data.examDateLabelEn || null,
      opensAt: data.opensAt ? new Date(data.opensAt) : null,
      closesAt,
      resultsReleaseAt,
      showAnswersAfterClose: data.showAnswersAfterClose !== false,
      preRegistrationOpen: Boolean(data.preRegistrationOpen),
      registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline) : null,
      questions: {
        create: pool.map((q, idx) => ({
          questionId: q.id,
          orderIndex: idx + 1,
          weight: 1,
        })),
      },
    },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
      makeupGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
      _count: { select: { questions: true } },
    },
  });

  await logAudit({
    actorId,
    action: 'OFFICIAL_EXAM_CREATED',
    targetType: 'Exam',
    targetId: exam.id,
    req,
    metadata: {
      assemblyMode,
      questionsPerCandidate,
      expectedCandidates,
      requiredPoolSize: computeRequiredPoolSize(questionsPerCandidate, expectedCandidates),
      durationMinutes,
      isPublished: exam.isPublished,
    },
  });

  return exam;
}

async function updateOfficialExam(examId, data, actor, req) {
  const existing = await prisma.exam.findUnique({ where: { id: examId } });
  if (!existing || existing.mode !== 'OFFICIAL') {
    throw new AppError(404, 'EXAM_NOT_FOUND', 'Official exam not found.');
  }
  if (actor && !actor.isAdmin && actor.fieldId && existing.fieldId !== Number(actor.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot modify exams from another field.');
  }

  const nextFieldId = data.fieldId !== undefined ? Number(data.fieldId) : existing.fieldId;
  const nextGroupId = data.questionGroupId !== undefined ? data.questionGroupId : existing.questionGroupId;
  const nextMakeupGroupId = data.makeupGroupId !== undefined ? data.makeupGroupId : existing.makeupGroupId;
  const nextAssemblyMode = data.assemblyMode || existing.assemblyMode;
  const nextExpected = data.expectedCandidates !== undefined ? Number(data.expectedCandidates) : existing.expectedCandidates;
  const nextMcq = data.mcqCount !== undefined ? data.mcqCount : existing.mcqCount;
  const nextShort = data.shortAnswerCount !== undefined ? data.shortAnswerCount : existing.shortAnswerCount;
  const splitSum = (Number(nextMcq) || 0) + (Number(nextShort) || 0);
  const nextPerCandidate =
    splitSum > 0
      ? splitSum
      : data.questionsPerCandidate !== undefined
        ? Number(data.questionsPerCandidate)
        : existing.questionsPerCandidate;
  const nextMinMcq = data.minutesPerMcq !== undefined ? Number(data.minutesPerMcq) : existing.minutesPerMcq;
  const nextMinShort =
    data.minutesPerShortAnswer !== undefined ? Number(data.minutesPerShortAnswer) : existing.minutesPerShortAnswer;
  const nextDuration =
    data.durationMinutes !== undefined
      ? Number(data.durationMinutes)
      : computeRecommendedDuration({
          mcqCount: nextMcq !== null && nextMcq !== undefined ? nextMcq : nextPerCandidate,
          shortAnswerCount: nextShort !== null && nextShort !== undefined ? nextShort : 0,
          minutesPerMcq: nextMinMcq,
          minutesPerShortAnswer: nextMinShort,
        });
  const nextPublished = data.isPublished !== undefined ? Boolean(data.isPublished) : existing.isPublished;

  if (nextPublished) {
    await assertOfficialPoolCapacity({
      fieldId: nextFieldId,
      questionGroupId: nextGroupId || null,
      questionsPerCandidate: nextPerCandidate,
      expectedCandidates: nextExpected,
      mcqCount: nextMcq,
      shortAnswerCount: nextShort,
    });
  }

  const updated = await prisma.exam.update({
    where: { id: examId },
    data: {
      ...(data.titleFa !== undefined ? { titleFa: data.titleFa } : {}),
      ...(data.titleEn !== undefined ? { titleEn: data.titleEn } : {}),
      ...(data.descriptionFa !== undefined ? { descriptionFa: data.descriptionFa } : {}),
      ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
      fieldId: nextFieldId,
      questionGroupId: nextGroupId || null,
      makeupGroupId: nextMakeupGroupId || null,
      assemblyMode: nextAssemblyMode,
      questionsPerCandidate: nextPerCandidate,
      expectedCandidates: nextExpected,
      mcqCount: nextMcq,
      shortAnswerCount: nextShort,
      minutesPerMcq: nextMinMcq,
      minutesPerShortAnswer: nextMinShort,
      durationMinutes: nextDuration,
      ...(data.negativeRatio !== undefined ? { negativeRatio: data.negativeRatio } : {}),
      ...(data.shuffleQuestions !== undefined ? { shuffleQuestions: data.shuffleQuestions } : {}),
      ...(data.shuffleOptions !== undefined ? { shuffleOptions: data.shuffleOptions } : {}),
      ...(data.maxAttempts !== undefined ? { maxAttempts: data.maxAttempts || 1 } : {}),
      isPublished: nextPublished,
      ...(data.examDate !== undefined ? { examDate: data.examDate ? new Date(data.examDate) : null } : {}),
      ...(data.examDateLabelFa !== undefined ? { examDateLabelFa: data.examDateLabelFa } : {}),
      ...(data.examDateLabelEn !== undefined ? { examDateLabelEn: data.examDateLabelEn } : {}),
      ...(data.opensAt !== undefined ? { opensAt: data.opensAt ? new Date(data.opensAt) : null } : {}),
      ...(data.closesAt !== undefined ? { closesAt: data.closesAt ? new Date(data.closesAt) : null } : {}),
      ...(data.resultsReleaseAt !== undefined
        ? { resultsReleaseAt: data.resultsReleaseAt ? new Date(data.resultsReleaseAt) : null }
        : {}),
      ...(data.showAnswersAfterClose !== undefined ? { showAnswersAfterClose: data.showAnswersAfterClose } : {}),
      ...(data.preRegistrationOpen !== undefined ? { preRegistrationOpen: data.preRegistrationOpen } : {}),
      ...(data.registrationDeadline !== undefined
        ? { registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline) : null }
        : {}),
    },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
      makeupGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
      _count: { select: { questions: true } },
    },
  });

  await logAudit({
    actorId: actor?.id || null,
    action: 'OFFICIAL_EXAM_UPDATED',
    targetType: 'Exam',
    targetId: examId,
    req,
    metadata: {
      assemblyMode: nextAssemblyMode,
      questionsPerCandidate: nextPerCandidate,
      expectedCandidates: nextExpected,
      durationMinutes: nextDuration,
      isPublished: nextPublished,
    },
  });

  return updated;
}

async function togglePublishExam(examId, isPublished, actor, req) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;

  const existing = await prisma.exam.findUnique({ where: { id: examId } });
  if (!existing) {
    throw new AppError(404, 'EXAM_NOT_FOUND', 'Exam not found.');
  }
  if (user && !user.isAdmin && user.fieldId && existing.fieldId !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot modify exams from another field.');
  }

  if (isPublished && existing.mode === 'OFFICIAL') {
    await assertOfficialPoolCapacity({
      fieldId: existing.fieldId,
      questionGroupId: existing.questionGroupId,
      questionsPerCandidate: existing.questionsPerCandidate,
      expectedCandidates: existing.expectedCandidates,
      mcqCount: existing.mcqCount,
      shortAnswerCount: existing.shortAnswerCount,
    });
  }

  const updated = await prisma.exam.update({
    where: { id: examId },
    data: { isPublished },
  });
  await logAudit({
    actorId,
    action: isPublished ? 'EXAM_PUBLISHED' : 'EXAM_UNPUBLISHED',
    targetType: 'Exam',
    targetId: examId,
    req,
  });
  return updated;
}

async function collectExamExposureAndUserSeen(examId, userId) {
  const priorAttempts = await prisma.examAttempt.findMany({
    where: { examId },
    select: {
      userId: true,
      questionOrder: true,
      answers: { select: { questionId: true } },
    },
  });

  const exposureCounts = new Map();
  const seenByUser = new Set();
  const usedByOthers = new Set();

  for (const a of priorAttempts) {
    const qIds =
      Array.isArray(a.questionOrder) && a.questionOrder.length > 0
        ? a.questionOrder.map(Number)
        : a.answers.map((ans) => ans.questionId);
    for (const qId of qIds) {
      if (!Number.isInteger(qId) || qId <= 0) continue;
      exposureCounts.set(qId, (exposureCounts.get(qId) || 0) + 1);
      if (a.userId === userId) {
        seenByUser.add(qId);
      } else {
        usedByOthers.add(qId);
      }
    }
  }

  return { exposureCounts, seenByUser, usedByOthers };
}

async function startOfficialExam(examId, userOrId) {
  const userId = typeof userOrId === 'object' ? userOrId.id : userOrId;
  const user = typeof userOrId === 'object' ? userOrId : null;

  await expireOverdueAttempts();

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      questions: {
        orderBy: { orderIndex: 'asc' },
        include: {
          question: {
            select: {
              id: true,
              fieldId: true,
              subjectId: true,
              topicId: true,
              groupId: true,
              type: true,
              difficulty: true,
              year: true,
              archivedAt: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (!exam || exam.mode !== 'OFFICIAL' || !exam.isPublished) {
    throw new AppError(404, 'EXAM_NOT_AVAILABLE', 'Official exam not found or not published.');
  }
  if (user && !user.isAdmin && user.fieldId && exam.fieldId !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'This exam belongs to a different academic field.');
  }

  const now = new Date();

  // Resume active in-progress attempt immediately
  const activeAttempt = await prisma.examAttempt.findFirst({
    where: {
      examId,
      userId,
      status: 'IN_PROGRESS',
      deadlineAt: { gt: now },
    },
    orderBy: { startedAt: 'desc' },
  });
  if (activeAttempt) {
    return activeAttempt;
  }

  // Check for an approved unexpired makeup authorization
  const activeMakeup = await prisma.makeupAuthorization.findFirst({
    where: {
      examId,
      userId,
      status: 'GRANTED',
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!activeMakeup) {
    if (exam.opensAt && now < new Date(exam.opensAt)) {
      throw new AppError(403, 'EXAM_NOT_STARTED', 'This official exam has not opened yet.', {
        opensAt: exam.opensAt,
      });
    }
    if (exam.closesAt && now > new Date(exam.closesAt)) {
      throw new AppError(403, 'EXAM_WINDOW_CLOSED', 'The time window for this official exam has closed.', {
        closesAt: exam.closesAt,
      });
    }
  }

  const completedNonMakeup = await prisma.examAttempt.count({
    where: {
      examId,
      userId,
      isMakeup: false,
      status: { not: 'IN_PROGRESS' },
    },
  });
  const maxAttempts = exam.maxAttempts || 1;
  if (completedNonMakeup >= maxAttempts && !activeMakeup) {
    throw new AppError(
      403,
      'EXAM_ALREADY_COMPLETED',
      'You have already completed this official exam. Retaking the same exam is not permitted; only a documented technical issue qualifies for an equivalent makeup form.',
    );
  }

  const { exposureCounts, seenByUser, usedByOthers } = await collectExamExposureAndUserSeen(examId, userId);

  let pool = [];
  if (activeMakeup) {
    const preferredGroupId = activeMakeup.makeupGroupId || exam.makeupGroupId;
    if (preferredGroupId) {
      pool = await fetchPoolQuestions({ fieldId: exam.fieldId, questionGroupId: preferredGroupId });
    } else if (exam.questionGroupId) {
      pool = await fetchPoolQuestions({ fieldId: exam.fieldId, questionGroupId: exam.questionGroupId });
    }
    // If preferred group doesn't have enough unseen questions, expand to full field published pool
    const unseenInPreferred = pool.filter((q) => !seenByUser.has(q.id));
    const neededCount = exam.questionsPerCandidate || exam.questions.length || 1;
    if (unseenInPreferred.length < neededCount) {
      const fieldPool = await fetchPoolQuestions({ fieldId: exam.fieldId });
      const seenIds = new Set(pool.map((q) => q.id));
      for (const q of fieldPool) {
        if (!seenIds.has(q.id)) pool.push(q);
      }
    }
  } else if (exam.assemblyMode === 'DYNAMIC_POOL') {
    pool = await fetchPoolQuestions({
      fieldId: exam.fieldId,
      questionGroupId: exam.questionGroupId,
    });
  } else {
    pool = exam.questions
      .map((eq) => eq.question)
      .filter((q) => q && !q.archivedAt);
  }

  if (pool.length === 0) {
    throw new AppError(400, 'EXAM_EMPTY', 'This exam does not have any published questions yet.');
  }

  const targetCount = activeMakeup
    ? Math.max(1, exam.questionsPerCandidate || exam.questions.length || 1)
    : exam.assemblyMode === 'FIXED'
      ? Math.min(pool.length, exam.questionsPerCandidate || pool.length)
      : Math.min(Math.max(1, exam.questionsPerCandidate || 1), pool.length);

  // For makeup attempts, STRICTLY exclude every question the candidate has already seen
  // For regular DYNAMIC_POOL attempts, prioritize questions unused by other candidates (0 overlap when pool >= perCand * expected)
  const excludedIds = activeMakeup ? seenByUser : exam.assemblyMode === 'DYNAMIC_POOL' ? usedByOthers : seenByUser;

  const selection = selectBalancedQuestions({
    pool,
    totalCount: targetCount,
    mcqCount: exam.mcqCount,
    shortAnswerCount: exam.shortAnswerCount,
    exposureCounts,
    excludedIds,
    strictExclude: Boolean(activeMakeup),
    shuffleFinal: exam.shuffleQuestions !== false,
  });

  if (!selection.ok) {
    throw new AppError(
      409,
      'INSUFFICIENT_UNSEEN_QUESTIONS',
      'Not enough unseen replacement questions exist to issue an equivalent makeup form without repeating exposed questions.',
      {
        available: selection.available,
        required: selection.required,
      },
    );
  }

  const picked = selection.picked;
  const questionOrder = picked.map((q) => q.id);
  const optionOrderMap = buildOptionOrderMap(picked, exam.shuffleOptions !== false);
  const deadlineAt = new Date(Date.now() + exam.durationMinutes * 60 * 1000);

  return prisma.$transaction(async (tx) => {
    const createdAttempt = await tx.examAttempt.create({
      data: {
        examId,
        userId,
        status: 'IN_PROGRESS',
        deadlineAt,
        totalQuestions: picked.length,
        questionOrder,
        optionOrderMap,
        isMakeup: Boolean(activeMakeup),
        makeupAuthId: activeMakeup ? activeMakeup.id : null,
      },
    });

    if (activeMakeup) {
      await tx.makeupAuthorization.update({
        where: { id: activeMakeup.id },
        data: { status: 'USED', usedAt: new Date() },
      });
    }

    return createdAttempt;
  });
}

async function startCustomExam(params, userOrId) {
  const userId = typeof userOrId === 'object' ? userOrId.id : userOrId;
  const user = typeof userOrId === 'object' ? userOrId : null;

  if (user && !user.isAdmin && user.fieldId && Number(params.fieldId) !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only start custom exams for your assigned field.');
  }

  const where = {
    fieldId: params.fieldId,
    subjectId: { in: params.subjectIds },
    status: 'PUBLISHED',
    archivedAt: null,
    ...(params.includeShortAnswer ? {} : { type: 'MCQ' }),
    ...(params.topicIds && params.topicIds.length > 0 ? { topicId: { in: params.topicIds } } : {}),
    ...(params.difficulties && params.difficulties.length > 0 ? { difficulty: { in: params.difficulties } } : {}),
    ...(params.yearFrom || params.yearTo
      ? {
          year: {
            ...(params.yearFrom ? { gte: params.yearFrom } : {}),
            ...(params.yearTo ? { lte: params.yearTo } : {}),
          },
        }
      : {}),
  };

  const candidates = await prisma.question.findMany({
    where,
    select: { id: true, subjectId: true, type: true },
  });

  if (candidates.length === 0) {
    throw new AppError(400, 'NO_MATCHING_QUESTIONS', 'No published questions matched your selected filters.');
  }

  // Prioritize unseen questions for this user (reduce item exposure in practice exams too!)
  const userAttempts = await prisma.examAttempt.findMany({
    where: { userId },
    select: {
      questionOrder: true,
      answers: { select: { questionId: true } },
    },
    take: 50,
    orderBy: { startedAt: 'desc' },
  });
  const seenByUser = new Set();
  const exposureCounts = new Map();
  for (const a of userAttempts) {
    const qIds =
      Array.isArray(a.questionOrder) && a.questionOrder.length > 0
        ? a.questionOrder.map(Number)
        : a.answers.map((ans) => ans.questionId);
    for (const qId of qIds) {
      seenByUser.add(qId);
      exposureCounts.set(qId, (exposureCounts.get(qId) || 0) + 1);
    }
  }

  const targetCount = Math.min(params.questionCount, candidates.length);
  const selection = selectBalancedQuestions({
    pool: candidates,
    totalCount: targetCount,
    exposureCounts,
    excludedIds: seenByUser,
    strictExclude: false,
    shuffleFinal: true,
  });

  const picked = selection.picked;
  const pickedMcq = picked.filter((q) => q.type === 'MCQ').length;
  const pickedShort = picked.filter((q) => q.type === 'SHORT_ANSWER').length;
  const durationMinutes =
    params.durationMinutes ||
    computeRecommendedDuration({
      mcqCount: pickedMcq,
      shortAnswerCount: pickedShort,
      minutesPerMcq: 1.5,
      minutesPerShortAnswer: 5,
    });
  const deadlineAt = new Date(Date.now() + durationMinutes * 60 * 1000);
  const questionOrder = picked.map((q) => q.id);
  const optionOrderMap = buildOptionOrderMap(picked, true);

  const field = await prisma.field.findUnique({ where: { id: params.fieldId } });

  return prisma.$transaction(async (tx) => {
    const customExam = await tx.exam.create({
      data: {
        titleFa: `آزمون تمرینی — ${field?.nameFa || 'کنکور ارشد'} (${picked.length} سوال)`,
        titleEn: `Practice Exam — ${field?.nameEn || 'M.Sc. Exam'} (${picked.length} Questions)`,
        mode: 'CUSTOM',
        assemblyMode: 'DYNAMIC_POOL',
        fieldId: params.fieldId,
        createdById: userId,
        questionsPerCandidate: picked.length,
        expectedCandidates: 1,
        mcqCount: pickedMcq,
        shortAnswerCount: pickedShort,
        durationMinutes,
        negativeRatio: params.negativeRatio,
        shuffleQuestions: true,
        shuffleOptions: true,
        maxAttempts: null,
        showAnswersAfterClose: true,
        isPublished: true,
        config: {
          subjectIds: params.subjectIds,
          topicIds: params.topicIds || [],
          difficulties: params.difficulties || [],
          yearFrom: params.yearFrom || null,
          yearTo: params.yearTo || null,
        },
        questions: {
          create: picked.map((q, idx) => ({
            questionId: q.id,
            orderIndex: idx + 1,
            weight: 1,
          })),
        },
      },
    });

    return tx.examAttempt.create({
      data: {
        examId: customExam.id,
        userId,
        status: 'IN_PROGRESS',
        deadlineAt,
        totalQuestions: picked.length,
        questionOrder,
        optionOrderMap,
        isMakeup: false,
      },
    });
  });
}

async function loadOrderedAttemptQuestions(attempt) {
  const orderedIds = getAttemptQuestionIds(attempt);
  if (orderedIds) {
    const qRows = await prisma.question.findMany({
      where: { id: { in: orderedIds } },
      include: {
        subject: { select: { id: true, nameFa: true, nameEn: true, coefficient: true } },
        topic: { select: { id: true, nameFa: true, nameEn: true } },
      },
    });
    const byId = new Map(qRows.map((q) => [q.id, q]));
    return orderedIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((q, idx) => ({
        orderIndex: idx + 1,
        weight: 1,
        question: q,
      }));
  }

  return attempt.exam.questions;
}

async function finalizeAttemptEvaluation(attemptId, finalStatusOnAuto = null) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: {
        include: {
          field: true,
          questions: {
            orderBy: { orderIndex: 'asc' },
            include: {
              question: {
                include: {
                  subject: true,
                  topic: true,
                },
              },
            },
          },
        },
      },
      answers: true,
    },
  });

  if (!attempt) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }

  const orderedExamQuestions = await loadOrderedAttemptQuestions(attempt);
  const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const result = evaluateAttempt({
    examQuestions: orderedExamQuestions,
    answersByQuestionId: answersMap,
    negativeRatio: attempt.exam.negativeRatio,
  });

  const nextStatus = finalStatusOnAuto || (result.pendingManualCount > 0 ? 'PENDING_GRADING' : 'GRADED');

  return prisma.$transaction(async (tx) => {
    for (const item of result.answerUpdates) {
      await tx.attemptAnswer.update({
        where: { id: item.id },
        data: { isCorrect: item.isCorrect },
      });
    }

    return tx.examAttempt.update({
      where: { id: attemptId },
      data: {
        status: nextStatus,
        submittedAt: attempt.submittedAt || new Date(),
        gradedAt: nextStatus === 'GRADED' ? new Date() : attempt.gradedAt,
        totalQuestions: result.totalQuestions,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        blankCount: result.blankCount,
        rawPercentage: result.rawPercentage,
        negativePercentage: result.negativePercentage,
        reportSummary: {
          bySubject: result.bySubject,
          byTopic: result.byTopic,
          strengths: result.strengths,
          weaknesses: result.weaknesses,
          pendingManualCount: result.pendingManualCount,
        },
      },
    });
  });
}

async function getAttemptState(attemptId, user) {
  let attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: {
        include: {
          field: { select: { id: true, nameFa: true, nameEn: true } },
          questions: {
            orderBy: { orderIndex: 'asc' },
            include: {
              question: {
                include: {
                  subject: { select: { id: true, nameFa: true, nameEn: true, coefficient: true } },
                  topic: { select: { id: true, nameFa: true, nameEn: true } },
                },
              },
            },
          },
        },
      },
      answers: true,
    },
  });

  if (!attempt) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }

  const canMonitor = user.isAdmin || user.permissions?.includes('sessions.monitor');
  if (attempt.userId !== user.id && !canMonitor) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot access this exam attempt.');
  }

  const now = new Date();
  if (attempt.status === 'IN_PROGRESS' && now > attempt.deadlineAt) {
    await finalizeAttemptEvaluation(attempt.id, 'EXPIRED');
    attempt = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: {
          include: {
            field: { select: { id: true, nameFa: true, nameEn: true } },
            questions: {
              orderBy: { orderIndex: 'asc' },
              include: {
                question: {
                  include: {
                    subject: { select: { id: true, nameFa: true, nameEn: true, coefficient: true } },
                    topic: { select: { id: true, nameFa: true, nameEn: true } },
                  },
                },
              },
            },
          },
        },
        answers: true,
      },
    });
  }

  const orderedExamQuestions = await loadOrderedAttemptQuestions(attempt);
  const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const remainingSeconds = Math.max(0, Math.floor((attempt.deadlineAt.getTime() - Date.now()) / 1000));

  return {
    id: attempt.id,
    examId: attempt.examId,
    titleFa: attempt.exam.titleFa,
    titleEn: attempt.exam.titleEn,
    mode: attempt.exam.mode,
    isMakeup: Boolean(attempt.isMakeup),
    optionsShuffled: Boolean(attempt.optionOrderMap),
    field: attempt.exam.field,
    durationMinutes: attempt.exam.durationMinutes,
    negativeRatio: attempt.exam.negativeRatio,
    closesAt: attempt.exam.closesAt,
    resultsReleaseAt: getEffectiveReleaseAt(attempt.exam),
    status: attempt.status,
    startedAt: attempt.startedAt,
    deadlineAt: attempt.deadlineAt,
    remainingSeconds,
    tabSwitchCount: attempt.tabSwitchCount,
    // NEVER send correctOption, sampleAnswer, or explanation during an active exam attempt!
    questions: orderedExamQuestions.map((eq) => {
      const q = eq.question;
      const ans = answersMap.get(q.id);
      const projectedOptions =
        q.type === 'MCQ' ? projectShuffledQuestionOptions(q, attempt.optionOrderMap) : {};
      const displaySelected =
        q.type === 'MCQ' && ans?.selectedOption
          ? mapCanonicalToDisplay(attempt.optionOrderMap, q.id, ans.selectedOption)
          : ans?.selectedOption || null;

      return {
        id: q.id,
        orderIndex: eq.orderIndex,
        type: q.type,
        difficulty: q.difficulty,
        year: q.year,
        sourceRef: q.sourceRef,
        subject: q.subject,
        topic: q.topic,
        textFa: q.textFa,
        textEn: q.textEn,
        optionA: q.type === 'MCQ' ? projectedOptions.optionA : null,
        optionB: q.type === 'MCQ' ? projectedOptions.optionB : null,
        optionC: q.type === 'MCQ' ? projectedOptions.optionC : null,
        optionD: q.type === 'MCQ' ? projectedOptions.optionD : null,
        optionAEn: q.type === 'MCQ' ? projectedOptions.optionAEn : null,
        optionBEn: q.type === 'MCQ' ? projectedOptions.optionBEn : null,
        optionCEn: q.type === 'MCQ' ? projectedOptions.optionCEn : null,
        optionDEn: q.type === 'MCQ' ? projectedOptions.optionDEn : null,
        selectedOption: displaySelected,
        textAnswer: ans?.textAnswer || '',
        isFlagged: Boolean(ans?.isFlagged),
      };
    }),
  };
}

async function isQuestionAllowedInAttempt(attempt, questionId) {
  const orderedIds = getAttemptQuestionIds(attempt);
  if (orderedIds) {
    return orderedIds.includes(Number(questionId));
  }
  const belongs = await prisma.examQuestion.findUnique({
    where: {
      examId_questionId: {
        examId: attempt.examId,
        questionId: Number(questionId),
      },
    },
    select: { questionId: true },
  });
  return Boolean(belongs);
}

async function saveAttemptAnswer(attemptId, userId, payload) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    throw new AppError(400, 'ATTEMPT_CLOSED', 'Exam attempt has already been submitted.');
  }
  if (Date.now() > attempt.deadlineAt.getTime() + 10000) {
    await finalizeAttemptEvaluation(attemptId, 'EXPIRED');
    throw new AppError(400, 'ATTEMPT_EXPIRED', 'Exam deadline has elapsed; attempt auto-submitted.');
  }

  const allowed = await isQuestionAllowedInAttempt(attempt, payload.questionId);
  if (!allowed) {
    throw new AppError(400, 'QUESTION_NOT_IN_EXAM', 'Question does not belong to this exam.');
  }

  const canonicalOption =
    payload.selectedOption !== undefined
      ? payload.selectedOption
        ? mapDisplayToCanonical(attempt.optionOrderMap, payload.questionId, payload.selectedOption)
        : null
      : undefined;

  return prisma.attemptAnswer.upsert({
    where: {
      attemptId_questionId: {
        attemptId,
        questionId: payload.questionId,
      },
    },
    create: {
      attemptId,
      questionId: payload.questionId,
      selectedOption: canonicalOption ?? null,
      textAnswer: payload.textAnswer ?? null,
      isFlagged: Boolean(payload.isFlagged),
      answeredAt: new Date(),
    },
    update: {
      ...(canonicalOption !== undefined ? { selectedOption: canonicalOption } : {}),
      ...(payload.textAnswer !== undefined ? { textAnswer: payload.textAnswer } : {}),
      ...(payload.isFlagged !== undefined ? { isFlagged: payload.isFlagged } : {}),
      answeredAt: new Date(),
    },
  });
}

async function recordBlurEvent(attemptId, userId, eventType) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId || attempt.status !== 'IN_PROGRESS') {
    return null;
  }
  const existingEvents = Array.isArray(attempt.blurEvents) ? attempt.blurEvents : [];
  const nextEvents = [...existingEvents.slice(-99), { type: eventType, at: new Date().toISOString() }];
  return prisma.examAttempt.update({
    where: { id: attemptId },
    data: {
      tabSwitchCount: { increment: 1 },
      blurEvents: nextEvents,
    },
    select: { tabSwitchCount: true },
  });
}

function dedupeLatestAnswers(answers = []) {
  const byQuestion = new Map();
  const nowMs = Date.now();
  for (const item of answers) {
    const qId = Number(item.questionId);
    if (!Number.isInteger(qId) || qId <= 0) continue;
    const parsedTs = item.updatedAt ? Date.parse(item.updatedAt) : nowMs;
    const safeMs = Number.isFinite(parsedTs) ? Math.min(parsedTs, nowMs) : nowMs;
    const prev = byQuestion.get(qId);
    if (!prev || safeMs >= prev.updatedAtMs) {
      byQuestion.set(qId, {
        questionId: qId,
        selectedOption: item.selectedOption ?? null,
        textAnswer: item.textAnswer ?? null,
        isFlagged: Boolean(item.isFlagged),
        updatedAtMs: safeMs,
        answeredAt: new Date(safeMs),
      });
    }
  }
  return Array.from(byQuestion.values());
}

/**
 * Batched answer + anti-cheat blur sync using a single PostgreSQL
 * INSERT ... ON CONFLICT DO UPDATE with Last-Write-Wins on answeredAt.
 * Translates shuffled display option slots back to canonical DB keys before persisting.
 */
async function syncAttemptBatch(attemptId, userId, payload = {}) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    return {
      syncedCount: 0,
      tabSwitchCount: attempt.tabSwitchCount,
      status: attempt.status,
      serverTime: new Date().toISOString(),
    };
  }
  if (Date.now() > attempt.deadlineAt.getTime() + 10000) {
    await finalizeAttemptEvaluation(attemptId, 'EXPIRED');
    throw new AppError(400, 'ATTEMPT_EXPIRED', 'Exam deadline has elapsed; attempt auto-submitted.');
  }

  const deduped = dedupeLatestAnswers(payload.answers || []);
  let syncedCount = 0;

  if (deduped.length > 0) {
    const orderedIds = getAttemptQuestionIds(attempt);
    let validSet;
    if (orderedIds) {
      validSet = new Set(orderedIds);
    } else {
      const validRows = await prisma.examQuestion.findMany({
        where: {
          examId: attempt.examId,
          questionId: { in: deduped.map((d) => d.questionId) },
        },
        select: { questionId: true },
      });
      validSet = new Set(validRows.map((r) => r.questionId));
    }

    const safeAnswers = deduped
      .filter((d) => validSet.has(d.questionId))
      .map((item) => ({
        ...item,
        selectedOption: item.selectedOption
          ? mapDisplayToCanonical(attempt.optionOrderMap, item.questionId, item.selectedOption)
          : null,
      }));

    if (safeAnswers.length > 0) {
      const valueTuples = safeAnswers.map(
        (item) =>
          Prisma.sql`(${attemptId}::int, ${item.questionId}::int, ${item.selectedOption}::text, ${item.textAnswer}::text, ${item.isFlagged}::boolean, ${item.answeredAt}::timestamp(3))`,
      );

      await prisma.$executeRaw`
        INSERT INTO "AttemptAnswer" ("attemptId", "questionId", "selectedOption", "textAnswer", "isFlagged", "answeredAt")
        VALUES ${Prisma.join(valueTuples)}
        ON CONFLICT ("attemptId", "questionId") DO UPDATE SET
          "selectedOption" = EXCLUDED."selectedOption",
          "textAnswer" = EXCLUDED."textAnswer",
          "isFlagged" = EXCLUDED."isFlagged",
          "answeredAt" = EXCLUDED."answeredAt"
        WHERE "AttemptAnswer"."answeredAt" IS NULL
           OR EXCLUDED."answeredAt" >= "AttemptAnswer"."answeredAt"
      `;
      syncedCount = safeAnswers.length;
    }
  }

  const incomingBlurs = Array.isArray(payload.blurEvents) ? payload.blurEvents : [];
  let nextTabSwitchCount = attempt.tabSwitchCount;

  if (incomingBlurs.length > 0) {
    const existingEvents = Array.isArray(attempt.blurEvents) ? attempt.blurEvents : [];
    const normalized = incomingBlurs.map((ev) => ({
      type: ev.eventType || 'TAB_HIDDEN',
      at: ev.at || new Date().toISOString(),
    }));
    const mergedEvents = [...existingEvents, ...normalized].slice(-100);
    const updatedAttempt = await prisma.examAttempt.update({
      where: { id: attemptId },
      data: {
        tabSwitchCount: { increment: normalized.length },
        blurEvents: mergedEvents,
      },
      select: { tabSwitchCount: true },
    });
    nextTabSwitchCount = updatedAttempt.tabSwitchCount;
  }

  return {
    syncedCount,
    tabSwitchCount: nextTabSwitchCount,
    status: 'IN_PROGRESS',
    serverTime: new Date().toISOString(),
  };
}

async function submitAttempt(attemptId, userId, finalPayload = null) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    return attempt;
  }
  if (finalPayload && ((finalPayload.answers && finalPayload.answers.length > 0) || (finalPayload.blurEvents && finalPayload.blurEvents.length > 0))) {
    try {
      await syncAttemptBatch(attemptId, userId, finalPayload);
    } catch (err) {
      if (err.code !== 'ATTEMPT_EXPIRED') throw err;
    }
  }
  return finalizeAttemptEvaluation(attemptId);
}

async function getReportCard(attemptId, user) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          specialty: true,
          field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
        },
      },
      gradedBy: { select: { id: true, username: true, fullName: true } },
      exam: {
        include: {
          field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
          questionGroup: {
            select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true },
          },
          questions: {
            orderBy: { orderIndex: 'asc' },
            include: {
              question: {
                include: {
                  subject: { select: { id: true, nameFa: true, nameEn: true, coefficient: true } },
                  topic: { select: { id: true, nameFa: true, nameEn: true } },
                },
              },
            },
          },
        },
      },
      answers: true,
    },
  });

  if (!attempt) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Report card not found.');
  }

  const canInspectOthers =
    user.isAdmin ||
    user.permissions?.includes('grading.view_queue') ||
    user.permissions?.includes('exams.manage') ||
    user.permissions?.includes('sessions.monitor');

  if (attempt.userId !== user.id && !canInspectOthers) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this report card.');
  }
  if (
    attempt.userId !== user.id &&
    !user.isAdmin &&
    !user.permissions?.includes('sessions.monitor') &&
    user.fieldId &&
    attempt.exam.fieldId !== Number(user.fieldId)
  ) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'This report card belongs to a different academic field.');
  }

  if (attempt.status === 'IN_PROGRESS') {
    throw new AppError(400, 'ATTEMPT_STILL_OPEN', 'Submit the exam first to view its report card.');
  }

  const released = isAnswerKeyReleased(attempt.exam, user);
  const resultsReleaseAt = getEffectiveReleaseAt(attempt.exam);

  const baseHeader = {
    id: attempt.id,
    status: attempt.status,
    isMakeup: Boolean(attempt.isMakeup),
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    gradedAt: attempt.gradedAt,
    candidate: attempt.user,
    gradedBy: attempt.gradedBy,
    answerKeyLocked: !released,
    resultsReleaseAt,
    exam: {
      id: attempt.exam.id,
      titleFa: attempt.exam.titleFa,
      titleEn: attempt.exam.titleEn,
      mode: attempt.exam.mode,
      assemblyMode: attempt.exam.assemblyMode,
      field: attempt.exam.field,
      questionGroup: attempt.exam.questionGroup,
      examDate: attempt.exam.examDate,
      examDateLabelFa: attempt.exam.examDateLabelFa || attempt.exam.questionGroup?.examDateLabelFa || null,
      examDateLabelEn: attempt.exam.examDateLabelEn || attempt.exam.questionGroup?.examDateLabelEn || null,
      durationMinutes: attempt.exam.durationMinutes,
      negativeRatio: attempt.exam.negativeRatio,
      closesAt: attempt.exam.closesAt,
      resultsReleaseAt,
    },
  };

  // Deferred Answer Key Embargo: withhold answer key, explanations, and scores until release window
  if (!released) {
    return {
      ...baseHeader,
      metrics: {
        totalQuestions: attempt.totalQuestions,
        correctCount: null,
        wrongCount: null,
        blankCount: null,
        rawPercentage: null,
        negativePercentage: null,
        tabSwitchCount: attempt.tabSwitchCount,
      },
      reportSummary: null,
      items: [],
    };
  }

  const orderedExamQuestions = await loadOrderedAttemptQuestions(attempt);
  const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  return {
    ...baseHeader,
    metrics: {
      totalQuestions: attempt.totalQuestions,
      correctCount: attempt.correctCount,
      wrongCount: attempt.wrongCount,
      blankCount: attempt.blankCount,
      rawPercentage: attempt.rawPercentage,
      negativePercentage: attempt.negativePercentage,
      tabSwitchCount: attempt.tabSwitchCount,
    },
    reportSummary: attempt.reportSummary,
    items: orderedExamQuestions.map((eq) => {
      const q = eq.question;
      const ans = answersMap.get(q.id);
      return {
        orderIndex: eq.orderIndex,
        questionId: q.id,
        type: q.type,
        difficulty: q.difficulty,
        year: q.year,
        sourceRef: q.sourceRef,
        subject: q.subject,
        topic: q.topic,
        textFa: q.textFa,
        textEn: q.textEn,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        optionAEn: q.optionAEn,
        optionBEn: q.optionBEn,
        optionCEn: q.optionCEn,
        optionDEn: q.optionDEn,
        correctOption: q.correctOption,
        sampleAnswerFa: q.sampleAnswerFa,
        sampleAnswerEn: q.sampleAnswerEn,
        explanationFa: q.explanationFa,
        explanationEn: q.explanationEn,
        selectedOption: ans?.selectedOption || null,
        textAnswer: ans?.textAnswer || null,
        isCorrect: ans?.isCorrect ?? null,
        manualScore: ans?.manualScore ?? null,
        graderNote: ans?.graderNote || null,
      };
    }),
  };
}

async function listMyReportCards(userId) {
  await expireOverdueAttempts();
  const attempts = await prisma.examAttempt.findMany({
    where: { userId },
    orderBy: { startedAt: 'desc' },
    include: {
      exam: {
        include: {
          field: { select: { id: true, nameFa: true, nameEn: true } },
        },
      },
    },
  });

  const viewerStub = { id: userId, isAdmin: false, permissions: [] };
  return attempts.map((a) => {
    const released = isAnswerKeyReleased(a.exam, viewerStub);
    const resultsReleaseAt = getEffectiveReleaseAt(a.exam);
    return {
      id: a.id,
      status: a.status,
      isMakeup: Boolean(a.isMakeup),
      resultsLocked: !released && a.status !== 'IN_PROGRESS',
      resultsReleaseAt,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt,
      deadlineAt: a.deadlineAt,
      totalQuestions: a.totalQuestions,
      correctCount: released ? a.correctCount : null,
      wrongCount: released ? a.wrongCount : null,
      blankCount: released ? a.blankCount : null,
      rawPercentage: released ? a.rawPercentage : null,
      negativePercentage: released ? a.negativePercentage : null,
      tabSwitchCount: a.tabSwitchCount,
      reportSummary: released ? a.reportSummary : null,
      exam: {
        id: a.exam.id,
        titleFa: a.exam.titleFa,
        titleEn: a.exam.titleEn,
        mode: a.exam.mode,
        assemblyMode: a.exam.assemblyMode,
        negativeRatio: a.exam.negativeRatio,
        field: a.exam.field,
      },
    };
  });
}

module.exports = {
  expireOverdueAttempts,
  getOfficialPoolStats,
  assertOfficialPoolCapacity,
  listOfficialExams,
  getUpcomingAnnouncements,
  preRegisterForExam,
  cancelExamRegistration,
  createOfficialExam,
  updateOfficialExam,
  togglePublishExam,
  collectExamExposureAndUserSeen,
  startOfficialExam,
  startCustomExam,
  finalizeAttemptEvaluation,
  getAttemptState,
  saveAttemptAnswer,
  recordBlurEvent,
  dedupeLatestAnswers,
  syncAttemptBatch,
  submitAttempt,
  getReportCard,
  listMyReportCards,
  fetchPoolQuestions,
};
