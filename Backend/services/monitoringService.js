const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');
const { expireOverdueAttempts } = require('./examService');
const { getPresenceSnapshot, maskIp } = require('../utils/presenceStore');

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function summarizeUserAgent(ua) {
  if (!ua || typeof ua !== 'string') return null;
  const lower = ua.toLowerCase();
  const browser = lower.includes('edg/')
    ? 'Edge'
    : lower.includes('chrome/')
      ? 'Chrome'
      : lower.includes('firefox/')
        ? 'Firefox'
        : lower.includes('safari/')
          ? 'Safari'
          : 'Other';
  const os = lower.includes('windows')
    ? 'Windows'
    : lower.includes('android')
      ? 'Android'
      : lower.includes('iphone') || lower.includes('ipad')
        ? 'iOS'
        : lower.includes('mac os')
          ? 'macOS'
          : lower.includes('linux')
            ? 'Linux'
            : 'Other';
  return `${browser} / ${os}`;
}

async function getMonitoringOverview({ mode = 'ALL', fieldId = null, search = '' } = {}) {
  await expireOverdueAttempts();
  const presence = getPresenceSnapshot();

  const where = {};
  if (mode === 'OFFICIAL' || mode === 'CUSTOM') {
    where.mode = mode;
  }
  if (fieldId && Number.isInteger(Number(fieldId)) && Number(fieldId) > 0) {
    where.fieldId = Number(fieldId);
  }
  const trimmed = String(search || '').trim();
  if (trimmed) {
    where.OR = [
      { titleFa: { contains: trimmed, mode: 'insensitive' } },
      { titleEn: { contains: trimmed, mode: 'insensitive' } },
    ];
  }

  const [exams, allExamsCount, totalRegistrations, allAttempts] = await Promise.all([
    prisma.exam.findMany({
      where,
      orderBy: [{ mode: 'asc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
        questionGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
        registrations: { select: { status: true } },
        attempts: {
          select: {
            id: true,
            userId: true,
            status: true,
            isMakeup: true,
            negativePercentage: true,
            tabSwitchCount: true,
          },
        },
      },
    }),
    prisma.exam.groupBy({ by: ['mode'], _count: true }),
    prisma.examRegistration.count({ where: { status: 'REGISTERED' } }),
    prisma.examAttempt.findMany({
      select: {
        id: true,
        userId: true,
        status: true,
        negativePercentage: true,
        tabSwitchCount: true,
        exam: { select: { mode: true } },
      },
    }),
  ]);

  const officialCountRow = allExamsCount.find((r) => r.mode === 'OFFICIAL');
  const customCountRow = allExamsCount.find((r) => r.mode === 'CUSTOM');

  const customAttemptsAll = allAttempts.filter((a) => a.exam.mode === 'CUSTOM');
  const customCompleted = customAttemptsAll.filter((a) => a.status !== 'IN_PROGRESS');
  const customUsers = new Set(customAttemptsAll.map((a) => a.userId));

  const examRows = exams.map((e) => {
    const registeredCount = e.registrations.filter((r) => r.status === 'REGISTERED').length;
    const cancelledCount = e.registrations.filter((r) => r.status === 'CANCELLED').length;
    const inProgressCount = e.attempts.filter((a) => a.status === 'IN_PROGRESS').length;
    const completedAttempts = e.attempts.filter((a) => a.status !== 'IN_PROGRESS');
    const pendingGradingCount = e.attempts.filter((a) => a.status === 'PENDING_GRADING').length;
    const expiredCount = e.attempts.filter((a) => a.status === 'EXPIRED').length;
    const makeupCount = e.attempts.filter((a) => a.isMakeup).length;
    const flaggedCount = e.attempts.filter((a) => a.tabSwitchCount > 0).length;
    const avgScore =
      completedAttempts.length > 0
        ? round2(
            completedAttempts.reduce((sum, a) => sum + Number(a.negativePercentage || 0), 0) /
              completedAttempts.length,
          )
        : null;

    return {
      id: e.id,
      titleFa: e.titleFa,
      titleEn: e.titleEn,
      mode: e.mode,
      assemblyMode: e.assemblyMode,
      isPublished: e.isPublished,
      field: e.field,
      questionGroup: e.questionGroup,
      examDateLabelFa: e.examDateLabelFa,
      examDateLabelEn: e.examDateLabelEn,
      durationMinutes: e.durationMinutes,
      questionsPerCandidate: e.questionsPerCandidate,
      expectedCandidates: e.expectedCandidates,
      opensAt: e.opensAt,
      closesAt: e.closesAt,
      resultsReleaseAt: e.resultsReleaseAt,
      registeredCount,
      cancelledCount,
      attemptCount: e.attempts.length,
      uniqueCandidates: new Set(e.attempts.map((a) => a.userId)).size,
      inProgressCount,
      completedCount: completedAttempts.length,
      pendingGradingCount,
      expiredCount,
      makeupCount,
      flaggedCount,
      avgNegativePercentage: avgScore,
    };
  });

  return {
    presence,
    summary: {
      officialExams: officialCountRow?._count || 0,
      customExams: customCountRow?._count || 0,
      totalRegistrations,
      totalAttempts: allAttempts.length,
      activeExamAttempts: allAttempts.filter((a) => a.status === 'IN_PROGRESS').length,
      completedAttempts: allAttempts.filter((a) => a.status !== 'IN_PROGRESS').length,
      flaggedAttempts: allAttempts.filter((a) => a.tabSwitchCount > 0).length,
      customPracticeSummary: {
        totalCustomAttempts: customAttemptsAll.length,
        uniquePracticeUsers: customUsers.size,
        avgNegativePercentage:
          customCompleted.length > 0
            ? round2(
                customCompleted.reduce((s, a) => s + Number(a.negativePercentage || 0), 0) /
                  customCompleted.length,
              )
            : null,
      },
    },
    exams: examRows,
  };
}

async function getExamDetails(examId, actorUser, req) {
  await expireOverdueAttempts();
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      questionGroup: { select: { id: true, titleFa: true, titleEn: true, year: true } },
      registrations: {
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              specialty: true,
              field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
            },
          },
        },
      },
      attempts: {
        orderBy: { startedAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              specialty: true,
              field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
            },
          },
          answers: {
            select: { answeredAt: true },
          },
        },
      },
    },
  });

  if (!exam) {
    throw new AppError(404, 'EXAM_NOT_FOUND', 'Exam not found.');
  }

  await logAudit({
    actorId: actorUser.id,
    action: 'ADMIN_VIEWED_EXAM_ANALYTICS',
    targetType: 'Exam',
    targetId: examId,
    req,
  });

  return {
    exam: {
      id: exam.id,
      titleFa: exam.titleFa,
      titleEn: exam.titleEn,
      mode: exam.mode,
      assemblyMode: exam.assemblyMode,
      isPublished: exam.isPublished,
      field: exam.field,
      questionGroup: exam.questionGroup,
      durationMinutes: exam.durationMinutes,
      questionsPerCandidate: exam.questionsPerCandidate,
      expectedCandidates: exam.expectedCandidates,
      opensAt: exam.opensAt,
      closesAt: exam.closesAt,
      resultsReleaseAt: exam.resultsReleaseAt,
    },
    registrations: exam.registrations.map((r) => ({
      id: r.id,
      status: r.status,
      specialty: r.specialty,
      createdAt: r.createdAt,
      user: r.user,
    })),
    attempts: exam.attempts.map((a) => {
      const timestamps = a.answers
        .map((ans) => (ans.answeredAt ? new Date(ans.answeredAt).getTime() : 0))
        .filter((t) => t > 0);
      const lastAnswerAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;
      return {
        id: a.id,
        user: a.user,
        status: a.status,
        isMakeup: Boolean(a.isMakeup),
        startedAt: a.startedAt,
        deadlineAt: a.deadlineAt,
        submittedAt: a.submittedAt,
        gradedAt: a.gradedAt,
        lastAnswerAt,
        answeredCount: a.answers.length,
        totalQuestions: a.totalQuestions,
        correctCount: a.correctCount,
        wrongCount: a.wrongCount,
        blankCount: a.blankCount,
        rawPercentage: a.rawPercentage,
        negativePercentage: a.negativePercentage,
        tabSwitchCount: a.tabSwitchCount,
      };
    }),
  };
}

async function listCandidatesOverview({ search = '' } = {}) {
  await expireOverdueAttempts();
  const trimmed = String(search || '').trim();

  const users = await prisma.user.findMany({
    where: {
      examAttempts: { some: {} },
      ...(trimmed
        ? {
            OR: [
              { username: { contains: trimmed, mode: 'insensitive' } },
              { fullName: { contains: trimmed, mode: 'insensitive' } },
              { email: { contains: trimmed, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      specialty: true,
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      examRegistrations: {
        where: { status: 'REGISTERED' },
        select: { id: true },
      },
      examAttempts: {
        orderBy: { startedAt: 'desc' },
        select: {
          id: true,
          status: true,
          isMakeup: true,
          startedAt: true,
          submittedAt: true,
          negativePercentage: true,
          tabSwitchCount: true,
          totalQuestions: true,
          correctCount: true,
          wrongCount: true,
          blankCount: true,
          exam: { select: { id: true, titleFa: true, titleEn: true, mode: true } },
        },
      },
    },
    take: 100,
  });

  return users.map((u) => {
    const completed = u.examAttempts.filter((a) => a.status !== 'IN_PROGRESS');
    const avgScore =
      completed.length > 0
        ? round2(
            completed.reduce((s, a) => s + Number(a.negativePercentage || 0), 0) / completed.length,
          )
        : null;
    return {
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      specialty: u.specialty,
      field: u.field,
      registeredExamsCount: u.examRegistrations.length,
      totalAttempts: u.examAttempts.length,
      officialAttempts: u.examAttempts.filter((a) => a.exam.mode === 'OFFICIAL').length,
      customAttempts: u.examAttempts.filter((a) => a.exam.mode === 'CUSTOM').length,
      avgNegativePercentage: avgScore,
      totalTabSwitches: u.examAttempts.reduce((s, a) => s + Number(a.tabSwitchCount || 0), 0),
      lastAttemptAt: u.examAttempts[0]?.startedAt || null,
      attempts: u.examAttempts.slice(0, 20),
    };
  });
}

async function getAttemptDiagnostics(attemptId, actorUser, req) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          specialty: true,
          field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
        },
      },
      exam: {
        select: {
          id: true,
          titleFa: true,
          titleEn: true,
          mode: true,
          assemblyMode: true,
          durationMinutes: true,
        },
      },
      answers: {
        select: { questionId: true, answeredAt: true, isFlagged: true },
      },
      tickets: {
        select: { id: true, subject: true, status: true, category: true, createdAt: true },
      },
      makeupAuthorization: {
        select: { id: true, reason: true, status: true, expiresAt: true, createdAt: true },
      },
    },
  });

  if (!attempt) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }

  const windowStart = new Date(attempt.startedAt.getTime() - 30 * 60_000);
  const windowEnd = new Date(Math.max(attempt.deadlineAt.getTime(), Date.now()) + 60 * 60_000);

  const authLogs = await prisma.securityAuditLog.findMany({
    where: {
      actorId: attempt.userId,
      createdAt: { gte: windowStart, lte: windowEnd },
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      id: true,
      action: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
    },
  });

  const timestamps = attempt.answers
    .map((a) => (a.answeredAt ? new Date(a.answeredAt).getTime() : 0))
    .filter((t) => t > 0);
  const lastAnswerAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;

  await logAudit({
    actorId: actorUser.id,
    action: 'ADMIN_VIEWED_ATTEMPT_DIAGNOSTICS',
    targetType: 'ExamAttempt',
    targetId: attemptId,
    req,
    metadata: { candidateId: attempt.userId },
  });

  return {
    attempt: {
      id: attempt.id,
      status: attempt.status,
      isMakeup: Boolean(attempt.isMakeup),
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      submittedAt: attempt.submittedAt,
      gradedAt: attempt.gradedAt,
      lastAnswerAt,
      answeredCount: attempt.answers.length,
      totalQuestions: attempt.totalQuestions,
      correctCount: attempt.correctCount,
      wrongCount: attempt.wrongCount,
      blankCount: attempt.blankCount,
      rawPercentage: attempt.rawPercentage,
      negativePercentage: attempt.negativePercentage,
      tabSwitchCount: attempt.tabSwitchCount,
      blurEvents: Array.isArray(attempt.blurEvents) ? attempt.blurEvents : [],
      user: attempt.user,
      exam: attempt.exam,
      tickets: attempt.tickets,
      makeupAuthorization: attempt.makeupAuthorization,
    },
    sessionEvents: authLogs.map((l) => ({
      id: l.id,
      action: l.action,
      maskedIp: maskIp(l.ipAddress),
      device: summarizeUserAgent(l.userAgent),
      createdAt: l.createdAt,
    })),
  };
}

module.exports = {
  getMonitoringOverview,
  getExamDetails,
  listCandidatesOverview,
  getAttemptDiagnostics,
  summarizeUserAgent,
};
