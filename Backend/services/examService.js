const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { evaluateAttempt } = require('../utils/scoring');
const { logAudit } = require('../utils/audit');
const { createNotification } = require('./notificationService');

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function listOfficialExams(user) {
  const canManage = user.isAdmin || user.permissions?.includes('exams.manage') || user.permissions?.includes('exams.create');
  const where = {
    mode: 'OFFICIAL',
    ...(canManage ? {} : { isPublished: true }),
    ...(!user.isAdmin && user.fieldId ? { fieldId: Number(user.fieldId) } : {}),
  };

  const exams = await prisma.exam.findMany({
    where,
    orderBy: [{ examDate: 'asc' }, { createdAt: 'desc' }],
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: {
        select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true },
      },
      createdBy: { select: { id: true, username: true } },
      registrations: {
        where: { userId: user.id },
        select: { status: true, createdAt: true },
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

  return exams.map((e) => ({
    id: e.id,
    titleFa: e.titleFa,
    titleEn: e.titleEn,
    descriptionFa: e.descriptionFa,
    descriptionEn: e.descriptionEn,
    field: e.field,
    questionGroup: e.questionGroup,
    createdBy: e.createdBy,
    durationMinutes: e.durationMinutes,
    negativeRatio: e.negativeRatio,
    isPublished: e.isPublished,
    examDate: e.examDate,
    examDateLabelFa: e.examDateLabelFa || e.questionGroup?.examDateLabelFa || null,
    examDateLabelEn: e.examDateLabelEn || e.questionGroup?.examDateLabelEn || null,
    preRegistrationOpen: e.preRegistrationOpen,
    registrationDeadline: e.registrationDeadline,
    isRegistered: e.registrations?.[0]?.status === 'REGISTERED',
    registrationCount: e._count.registrations,
    questionCount: e._count.questions,
    attemptCount: e._count.attempts,
    createdAt: e.createdAt,
  }));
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
    durationMinutes: e.durationMinutes,
    negativeRatio: e.negativeRatio,
    examDate: e.examDate,
    examDateLabelFa: e.examDateLabelFa || e.questionGroup?.examDateLabelFa || null,
    examDateLabelEn: e.examDateLabelEn || e.questionGroup?.examDateLabelEn || null,
    registrationDeadline: e.registrationDeadline,
    questionCount: e._count.questions,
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
    titleFa: `پیش‌ثبت‌نام آزمون تایید شد`,
    titleEn: `Exam Pre-Registration Confirmed`,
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
    titleFa: `لغو پیش‌ثبت‌نام آزمون`,
    titleEn: `Exam Pre-Registration Cancelled`,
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

  let questions = [];
  if (data.questionIds && data.questionIds.length > 0) {
    questions = await prisma.question.findMany({
      where: { id: { in: data.questionIds }, fieldId: Number(data.fieldId), status: 'PUBLISHED', archivedAt: null },
      select: { id: true },
    });
  } else if (data.questionGroupId) {
    questions = await prisma.question.findMany({
      where: { groupId: data.questionGroupId, fieldId: Number(data.fieldId), status: 'PUBLISHED', archivedAt: null },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
  }

  if (questions.length === 0) {
    throw new AppError(400, 'NO_VALID_QUESTIONS', 'No published questions matched the selected IDs or question group.');
  }

  const exam = await prisma.exam.create({
    data: {
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      descriptionFa: data.descriptionFa || null,
      descriptionEn: data.descriptionEn || null,
      mode: 'OFFICIAL',
      fieldId: data.fieldId,
      questionGroupId: data.questionGroupId || null,
      createdById: actorId,
      durationMinutes: data.durationMinutes,
      negativeRatio: data.negativeRatio,
      isPublished: data.isPublished,
      examDate: data.examDate ? new Date(data.examDate) : null,
      examDateLabelFa: data.examDateLabelFa || null,
      examDateLabelEn: data.examDateLabelEn || null,
      preRegistrationOpen: Boolean(data.preRegistrationOpen),
      registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline) : null,
      questions: {
        create: questions.map((q, idx) => ({
          questionId: q.id,
          orderIndex: idx + 1,
          weight: 1,
        })),
      },
    },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
      _count: { select: { questions: true } },
    },
  });

  await logAudit({
    actorId,
    action: 'OFFICIAL_EXAM_CREATED',
    targetType: 'Exam',
    targetId: exam.id,
    req,
  });

  return exam;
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

async function startOfficialExam(examId, userOrId) {
  const userId = typeof userOrId === 'object' ? userOrId.id : userOrId;
  const user = typeof userOrId === 'object' ? userOrId : null;

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: { _count: { select: { questions: true } } },
  });

  if (!exam || exam.mode !== 'OFFICIAL' || !exam.isPublished) {
    throw new AppError(404, 'EXAM_NOT_AVAILABLE', 'Official exam not found or not published.');
  }
  if (user && !user.isAdmin && user.fieldId && exam.fieldId !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'This exam belongs to a different academic field.');
  }
  if (exam._count.questions === 0) {
    throw new AppError(400, 'EXAM_EMPTY', 'This exam does not have any questions yet.');
  }

  // Resume existing active attempt if not expired
  const activeAttempt = await prisma.examAttempt.findFirst({
    where: {
      examId,
      userId,
      status: 'IN_PROGRESS',
      deadlineAt: { gt: new Date() },
    },
    orderBy: { startedAt: 'desc' },
  });

  if (activeAttempt) {
    return activeAttempt;
  }

  const deadlineAt = new Date(Date.now() + exam.durationMinutes * 60 * 1000);
  return prisma.examAttempt.create({
    data: {
      examId,
      userId,
      status: 'IN_PROGRESS',
      deadlineAt,
      totalQuestions: exam._count.questions,
    },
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
    select: { id: true },
  });

  if (candidates.length === 0) {
    throw new AppError(400, 'NO_MATCHING_QUESTIONS', 'No published questions matched your selected filters.');
  }

  const picked = shuffleArray(candidates).slice(0, Math.min(params.questionCount, candidates.length));
  const durationMinutes = params.durationMinutes || Math.max(5, Math.ceil(picked.length * 1.5));
  const deadlineAt = new Date(Date.now() + durationMinutes * 60 * 1000);

  const field = await prisma.field.findUnique({ where: { id: params.fieldId } });

  const attempt = await prisma.$transaction(async (tx) => {
    const customExam = await tx.exam.create({
      data: {
        titleFa: `آزمون شخصی — ${field?.nameFa || 'کنکور ارشد'} (${picked.length} سوال)`,
        titleEn: `Custom Practice — ${field?.nameEn || 'M.Sc. Exam'} (${picked.length} Questions)`,
        mode: 'CUSTOM',
        fieldId: params.fieldId,
        createdById: userId,
        durationMinutes,
        negativeRatio: params.negativeRatio,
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
      },
    });
  });

  return attempt;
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

  const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const result = evaluateAttempt({
    examQuestions: attempt.exam.questions,
    answersByQuestionId: answersMap,
    negativeRatio: attempt.exam.negativeRatio,
  });

  const nextStatus = finalStatusOnAuto || (result.pendingManualCount > 0 ? 'PENDING_GRADING' : 'GRADED');

  const updated = await prisma.$transaction(async (tx) => {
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

  return updated;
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

  const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const remainingSeconds = Math.max(0, Math.floor((attempt.deadlineAt.getTime() - Date.now()) / 1000));

  return {
    id: attempt.id,
    examId: attempt.examId,
    titleFa: attempt.exam.titleFa,
    titleEn: attempt.exam.titleEn,
    mode: attempt.exam.mode,
    field: attempt.exam.field,
    durationMinutes: attempt.exam.durationMinutes,
    negativeRatio: attempt.exam.negativeRatio,
    status: attempt.status,
    startedAt: attempt.startedAt,
    deadlineAt: attempt.deadlineAt,
    remainingSeconds,
    tabSwitchCount: attempt.tabSwitchCount,
    questions: attempt.exam.questions.map((eq) => {
      const q = eq.question;
      const ans = answersMap.get(q.id);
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
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        optionAEn: q.optionAEn,
        optionBEn: q.optionBEn,
        optionCEn: q.optionCEn,
        optionDEn: q.optionDEn,
        selectedOption: ans?.selectedOption || null,
        textAnswer: ans?.textAnswer || '',
        isFlagged: Boolean(ans?.isFlagged),
      };
    }),
  };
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

  const belongs = await prisma.examQuestion.findUnique({
    where: {
      examId_questionId: {
        examId: attempt.examId,
        questionId: payload.questionId,
      },
    },
  });
  if (!belongs) {
    throw new AppError(400, 'QUESTION_NOT_IN_EXAM', 'Question does not belong to this exam.');
  }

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
      selectedOption: payload.selectedOption ?? null,
      textAnswer: payload.textAnswer ?? null,
      isFlagged: Boolean(payload.isFlagged),
      answeredAt: new Date(),
    },
    update: {
      ...(payload.selectedOption !== undefined ? { selectedOption: payload.selectedOption } : {}),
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
    // Clamp future client clocks to server "now" so a tampered clock cannot permanently lock out updates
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
    const validRows = await prisma.examQuestion.findMany({
      where: {
        examId: attempt.examId,
        questionId: { in: deduped.map((d) => d.questionId) },
      },
      select: { questionId: true },
    });
    const validSet = new Set(validRows.map((r) => r.questionId));
    const safeAnswers = deduped.filter((d) => validSet.has(d.questionId));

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

  const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  return {
    id: attempt.id,
    status: attempt.status,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    gradedAt: attempt.gradedAt,
    candidate: attempt.user,
    gradedBy: attempt.gradedBy,
    exam: {
      id: attempt.exam.id,
      titleFa: attempt.exam.titleFa,
      titleEn: attempt.exam.titleEn,
      mode: attempt.exam.mode,
      field: attempt.exam.field,
      questionGroup: attempt.exam.questionGroup,
      examDate: attempt.exam.examDate,
      examDateLabelFa: attempt.exam.examDateLabelFa || attempt.exam.questionGroup?.examDateLabelFa || null,
      examDateLabelEn: attempt.exam.examDateLabelEn || attempt.exam.questionGroup?.examDateLabelEn || null,
      durationMinutes: attempt.exam.durationMinutes,
      negativeRatio: attempt.exam.negativeRatio,
    },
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
    items: attempt.exam.questions.map((eq) => {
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

  return attempts.map((a) => ({
    id: a.id,
    status: a.status,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt,
    deadlineAt: a.deadlineAt,
    totalQuestions: a.totalQuestions,
    correctCount: a.correctCount,
    wrongCount: a.wrongCount,
    blankCount: a.blankCount,
    rawPercentage: a.rawPercentage,
    negativePercentage: a.negativePercentage,
    tabSwitchCount: a.tabSwitchCount,
    reportSummary: a.reportSummary,
    exam: {
      id: a.exam.id,
      titleFa: a.exam.titleFa,
      titleEn: a.exam.titleEn,
      mode: a.exam.mode,
      negativeRatio: a.exam.negativeRatio,
      field: a.exam.field,
    },
  }));
}

module.exports = {
  listOfficialExams,
  getUpcomingAnnouncements,
  preRegisterForExam,
  cancelExamRegistration,
  createOfficialExam,
  togglePublishExam,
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
};
