const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');
const { createNotification } = require('./notificationService');
const {
  expireOverdueAttempts,
  collectExamExposureAndUserSeen,
  fetchPoolQuestions,
} = require('./examService');
const { selectBalancedQuestions } = require('../utils/examIntegrity');

async function listTickets(user) {
  const canViewAll = user.isAdmin || user.permissions?.includes('tickets.view_all');
  const where = canViewAll ? {} : { userId: user.id };

  return prisma.supportTicket.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      user: { select: { id: true, username: true, fullName: true, email: true } },
      assignedTo: { select: { id: true, username: true, fullName: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
        where: canViewAll ? {} : { isInternal: false },
        include: {
          sender: { select: { id: true, username: true, fullName: true } },
        },
      },
    },
  });
}

async function createTicket(actor, data, req) {
  const userId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;
  const isStaff = Boolean(user && (user.isAdmin || user.permissions?.includes('tickets.view_all')));

  if (data.attemptId && !isStaff) {
    const attempt = await prisma.examAttempt.findUnique({
      where: { id: data.attemptId },
      select: { id: true, userId: true },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only reference your own exam attempts in support tickets.');
    }
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      userId,
      category: data.category,
      priority: data.priority,
      subject: data.subject,
      attemptId: data.attemptId || null,
      questionId: data.questionId || null,
      messages: {
        create: {
          senderId: userId,
          body: data.body,
          isInternal: false,
        },
      },
    },
    include: {
      user: { select: { id: true, username: true, fullName: true, email: true } },
      messages: {
        include: { sender: { select: { id: true, username: true, fullName: true } } },
      },
    },
  });

  await logAudit({
    actorId: userId,
    action: 'TICKET_CREATED',
    targetType: 'SupportTicket',
    targetId: ticket.id,
    req,
    metadata: { category: ticket.category },
  });

  return ticket;
}

async function replyTicket(ticketId, user, { body, isInternal }, req) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const canReplyAll = user.isAdmin || user.permissions?.includes('tickets.view_all');
  if (ticket.userId !== user.id && !canReplyAll) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot reply to this ticket.');
  }

  if (ticket.status === 'CLOSED') {
    if (!canReplyAll) {
      throw new AppError(
        400,
        'TICKET_CLOSED',
        'This ticket is closed and can no longer receive replies. Please open a new ticket if needed.',
      );
    }
    if (!isInternal) {
      throw new AppError(
        400,
        'TICKET_CLOSED_INTERNAL_ONLY',
        'Only internal staff notes are allowed on a closed ticket. Reopen the ticket to reply publicly.',
      );
    }
  }

  const msg = await prisma.$transaction(async (tx) => {
    const created = await tx.ticketMessage.create({
      data: {
        ticketId,
        senderId: user.id,
        body,
        isInternal: canReplyAll ? Boolean(isInternal) : false,
      },
      include: { sender: { select: { id: true, username: true, fullName: true } } },
    });

    await tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        updatedAt: new Date(),
        ...(canReplyAll && !ticket.assignedToId && ticket.status !== 'CLOSED'
          ? { assignedToId: user.id, status: 'IN_REVIEW' }
          : {}),
      },
    });

    return created;
  });

  if (canReplyAll && !isInternal && ticket.userId !== user.id) {
    await createNotification({
      userId: ticket.userId,
      type: 'SYSTEM',
      titleFa: 'پاسخ جدید پشتیبانی',
      titleEn: 'New Support Reply',
      bodyFa: `پاسخ جدیدی برای تیکت «${ticket.subject}» ثبت شد.`,
      bodyEn: `A staff member replied to your ticket "${ticket.subject}".`,
      link: '/support',
    });
  }

  await logAudit({
    actorId: user.id,
    action: 'TICKET_REPLIED',
    targetType: 'SupportTicket',
    targetId: ticketId,
    req,
  });

  return msg;
}

async function updateTicketStatus(ticketId, user, status, req) {
  const existing = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!existing) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const ticket = await prisma.supportTicket.update({
    where: { id: ticketId },
    data: {
      status,
      assignedToId: user.id,
    },
  });

  if (existing.userId !== user.id && existing.status !== status) {
    await createNotification({
      userId: existing.userId,
      type: 'SYSTEM',
      titleFa: 'تغییر وضعیت تیکت پشتیبانی',
      titleEn: 'Support Ticket Status Updated',
      bodyFa: `وضعیت تیکت «${existing.subject}» به ${status} تغییر یافت.`,
      bodyEn: `The status of your ticket "${existing.subject}" changed to ${status}.`,
      link: '/support',
    });
  }

  await logAudit({
    actorId: user.id,
    action: 'TICKET_STATUS_UPDATED',
    targetType: 'SupportTicket',
    targetId: ticketId,
    req,
    metadata: { status },
  });

  return ticket;
}

async function listActiveSessions() {
  const now = new Date();
  await expireOverdueAttempts(now);

  const sessions = await prisma.examAttempt.findMany({
    where: {
      status: 'IN_PROGRESS',
      deadlineAt: { gt: now },
    },
    orderBy: { startedAt: 'desc' },
    take: 50,
    include: {
      user: { select: { id: true, username: true, email: true } },
      exam: { select: { id: true, titleFa: true, titleEn: true, mode: true } },
      _count: { select: { answers: true } },
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    user: s.user,
    exam: s.exam,
    startedAt: s.startedAt,
    deadlineAt: s.deadlineAt,
    remainingSeconds: Math.max(0, Math.floor((s.deadlineAt.getTime() - Date.now()) / 1000)),
    answeredCount: s._count.answers,
    totalQuestions: s.totalQuestions,
    tabSwitchCount: s.tabSwitchCount,
    isMakeup: Boolean(s.isMakeup),
  }));
}

async function getTicketCandidateContext(ticketId, actorUser) {
  if (!actorUser.isAdmin && !actorUser.permissions?.includes('exams.manage')) {
    throw new AppError(403, 'FORBIDDEN', 'Only exam administrators can manage official exam requests.');
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, userId: true, attemptId: true, status: true, user: { select: { id: true, username: true, fullName: true, fieldId: true } } },
  });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const [officialExams, attempts, makeups] = await Promise.all([
    prisma.exam.findMany({
      where: {
        mode: 'OFFICIAL',
        ...(ticket.user?.fieldId ? { fieldId: ticket.user.fieldId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        titleFa: true,
        titleEn: true,
        fieldId: true,
        questionGroupId: true,
        makeupGroupId: true,
        questionsPerCandidate: true,
        mcqCount: true,
        shortAnswerCount: true,
        isPublished: true,
      },
    }),
    prisma.examAttempt.findMany({
      where: { userId: ticket.userId, exam: { mode: 'OFFICIAL' } },
      orderBy: { startedAt: 'desc' },
      include: {
        exam: { select: { id: true, titleFa: true, titleEn: true, fieldId: true, questionsPerCandidate: true } },
      },
    }),
    prisma.makeupAuthorization.findMany({
      where: { userId: ticket.userId },
      orderBy: { createdAt: 'desc' },
      include: {
        exam: { select: { id: true, titleFa: true, titleEn: true } },
        grantedBy: { select: { id: true, username: true, fullName: true } },
      },
    }),
  ]);

  const fieldIds = [...new Set(officialExams.map((e) => e.fieldId))];
  const groups = fieldIds.length > 0
    ? await prisma.questionGroup.findMany({
        where: { fieldId: { in: fieldIds }, archivedAt: null },
        orderBy: [{ year: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          fieldId: true,
          titleFa: true,
          titleEn: true,
          year: true,
          _count: { select: { questions: { where: { status: 'PUBLISHED', archivedAt: null } } } },
        },
      })
    : [];

  const examOptions = [];
  for (const ex of officialExams) {
    const { seenByUser } = await collectExamExposureAndUserSeen(ex.id, ticket.userId);
    const pool = await fetchPoolQuestions({ fieldId: ex.fieldId });
    const unseenCount = pool.filter((q) => !seenByUser.has(q.id)).length;
    examOptions.push({
      ...ex,
      unseenAvailable: unseenCount,
      requiredForMakeup: Math.max(1, ex.questionsPerCandidate || 1),
    });
  }

  return {
    candidate: ticket.user,
    officialAttempts: attempts.map((a) => ({
      id: a.id,
      examId: a.examId,
      examTitleFa: a.exam.titleFa,
      examTitleEn: a.exam.titleEn,
      status: a.status,
      isMakeup: Boolean(a.isMakeup),
      startedAt: a.startedAt,
      submittedAt: a.submittedAt,
      negativePercentage: a.negativePercentage,
      totalQuestions: a.totalQuestions,
    })),
    officialExams: examOptions,
    makeupAuthorizations: makeups,
    groups,
  };
}

async function rejectExamRetakeRequest(ticketId, actorUser, { reason, closeTicket = true }, req) {
  if (!actorUser.isAdmin && !actorUser.permissions?.includes('exams.manage')) {
    throw new AppError(403, 'FORBIDDEN', 'Only exam administrators can reject official exam retake requests.');
  }

  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const nextStatus = closeTicket ? 'CLOSED' : 'RESOLVED';
  const replyText = `درخواست شرکت مجدد در آزمون رسمی رد شد. دلیل: ${reason}\nطبق استانداردهای سنجش، آزمون رسمی پس از مشاهده سوالات قابل ابطال و تکرار با همان سوالات نیست. برای تمرین بیشتر می‌توانید از بخش «آزمون‌های تمرینی» استفاده کنید.`;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.ticketMessage.create({
      data: {
        ticketId,
        senderId: actorUser.id,
        body: replyText,
        isInternal: false,
      },
    });
    return tx.supportTicket.update({
      where: { id: ticketId },
      data: { status: nextStatus, assignedToId: actorUser.id, updatedAt: new Date() },
    });
  });

  if (ticket.userId !== actorUser.id) {
    await createNotification({
      userId: ticket.userId,
      type: 'EXAM_REQUEST_DECIDED',
      titleFa: 'نتیجه بررسی درخواست آزمون',
      titleEn: 'Official Exam Request Decision',
      bodyFa: `درخواست شما برای تکرار آزمون رسمی در تیکت «${ticket.subject}» رد شد. برای تمرین بیشتر به بخش آزمون‌های تمرینی مراجعه کنید.`,
      bodyEn: `Your retake request for ticket "${ticket.subject}" was declined. You can continue practicing in Practice Exams.`,
      link: '/exams',
    });
  }

  await logAudit({
    actorId: actorUser.id,
    action: 'OFFICIAL_EXAM_RETAKE_REJECTED',
    targetType: 'SupportTicket',
    targetId: ticketId,
    req,
    metadata: { reason, candidateId: ticket.userId, nextStatus },
  });

  return updated;
}

async function grantExamMakeup(ticketId, actorUser, { examId, reason, expiresInHours = 72, makeupGroupId = null }, req) {
  if (!actorUser.isAdmin && !actorUser.permissions?.includes('exams.manage')) {
    throw new AppError(403, 'FORBIDDEN', 'Only exam administrators can authorize makeup exams.');
  }

  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const exam = await prisma.exam.findUnique({
    where: { id: Number(examId) },
    include: { _count: { select: { questions: true } } },
  });
  if (!exam || exam.mode !== 'OFFICIAL') {
    throw new AppError(404, 'EXAM_NOT_FOUND', 'Official exam not found.');
  }

  if (makeupGroupId) {
    const mGroup = await prisma.questionGroup.findUnique({
      where: { id: Number(makeupGroupId) },
      select: { id: true, fieldId: true, archivedAt: true },
    });
    if (!mGroup || mGroup.archivedAt || mGroup.fieldId !== exam.fieldId) {
      throw new AppError(400, 'GROUP_FIELD_MISMATCH', 'Selected makeup group does not belong to the exam field.');
    }
  }

  // Verify enough UNSEEN replacement questions exist before issuing makeup authorization
  const { exposureCounts, seenByUser } = await collectExamExposureAndUserSeen(exam.id, ticket.userId);
  const preferredGroupId = makeupGroupId ? Number(makeupGroupId) : exam.makeupGroupId || exam.questionGroupId;
  let pool = preferredGroupId
    ? await fetchPoolQuestions({ fieldId: exam.fieldId, questionGroupId: preferredGroupId })
    : await fetchPoolQuestions({ fieldId: exam.fieldId });

  const neededCount = Math.max(1, exam.questionsPerCandidate || exam._count.questions || 1);
  if (pool.filter((q) => !seenByUser.has(q.id)).length < neededCount) {
    const fullFieldPool = await fetchPoolQuestions({ fieldId: exam.fieldId });
    const ids = new Set(pool.map((q) => q.id));
    for (const q of fullFieldPool) {
      if (!ids.has(q.id)) pool.push(q);
    }
  }

  const check = selectBalancedQuestions({
    pool,
    totalCount: neededCount,
    mcqCount: exam.mcqCount,
    shortAnswerCount: exam.shortAnswerCount,
    exposureCounts,
    excludedIds: seenByUser,
    strictExclude: true,
    shuffleFinal: false,
  });

  if (!check.ok) {
    throw new AppError(
      409,
      'INSUFFICIENT_UNSEEN_QUESTIONS',
      `Cannot authorize makeup exam: requires ${check.required} unseen questions, but only ${check.available} unseen questions remain for this candidate.`,
      { available: check.available, required: check.required },
    );
  }

  const expiresAt = new Date(Date.now() + Number(expiresInHours) * 3600 * 1000);
  const replyText = `به دلیل اختلال فنی مستند، مجوز شرکت در «آزمون جبرانی (فرم جدید و غیرتکراری)» برای آزمون «${exam.titleFa}» صادر شد.\nدلیل ثبت‌شده: ${reason}\nمهلت شروع آزمون جبرانی: ${expiresAt.toLocaleString('fa-IR')}`;

  const auth = await prisma.$transaction(async (tx) => {
    const created = await tx.makeupAuthorization.create({
      data: {
        examId: exam.id,
        userId: ticket.userId,
        ticketId,
        grantedById: actorUser.id,
        makeupGroupId: makeupGroupId ? Number(makeupGroupId) : null,
        reason,
        status: 'GRANTED',
        expiresAt,
      },
    });

    await tx.ticketMessage.create({
      data: {
        ticketId,
        senderId: actorUser.id,
        body: replyText,
        isInternal: false,
      },
    });

    await tx.supportTicket.update({
      where: { id: ticketId },
      data: { status: 'RESOLVED', assignedToId: actorUser.id, updatedAt: new Date() },
    });

    return created;
  });

  if (ticket.userId !== actorUser.id) {
    await createNotification({
      userId: ticket.userId,
      type: 'EXAM_MAKEUP_GRANTED',
      titleFa: 'مجوز آزمون جبرانی (فرم جدید) صادر شد',
      titleEn: 'Makeup Exam Authorized (New Form)',
      bodyFa: `مجوز شرکت در فرم جدید آزمون «${exam.titleFa}» تا ${expiresAt.toLocaleString('fa-IR')} برای شما فعال شد.`,
      bodyEn: `A replacement makeup form for "${exam.titleEn}" is available until ${expiresAt.toISOString()}.`,
      link: '/exams',
    });
  }

  await logAudit({
    actorId: actorUser.id,
    action: 'OFFICIAL_EXAM_MAKEUP_GRANTED',
    targetType: 'MakeupAuthorization',
    targetId: auth.id,
    req,
    metadata: { examId: exam.id, candidateId: ticket.userId, ticketId, reason, expiresAt },
  });

  return auth;
}

module.exports = {
  listTickets,
  createTicket,
  replyTicket,
  updateTicketStatus,
  listActiveSessions,
  getTicketCandidateContext,
  rejectExamRetakeRequest,
  grantExamMakeup,
};
