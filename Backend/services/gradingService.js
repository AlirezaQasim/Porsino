const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { finalizeAttemptEvaluation } = require('./examService');
const { logAudit } = require('../utils/audit');

async function listGradingQueue(status = 'ALL', viewerUser = null) {
  const where = {
    ...(status === 'PENDING'
      ? { status: 'PENDING_GRADING' }
      : status === 'GRADED'
        ? { status: 'GRADED' }
        : { status: { in: ['PENDING_GRADING', 'GRADED', 'EXPIRED'] } }),
    ...(viewerUser && !viewerUser.isAdmin && viewerUser.fieldId
      ? { exam: { fieldId: Number(viewerUser.fieldId) } }
      : {}),
  };

  const attempts = await prisma.examAttempt.findMany({
    where,
    take: 60,
    orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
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
      gradedBy: { select: { id: true, username: true } },
      exam: {
        select: {
          id: true,
          titleFa: true,
          titleEn: true,
          mode: true,
          examDate: true,
          examDateLabelFa: true,
          examDateLabelEn: true,
          createdById: true,
          field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
          questionGroup: {
            select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true },
          },
        },
      },
      answers: {
        include: {
          question: { select: { type: true } },
        },
      },
    },
  });

  return attempts.map((a) => ({
    id: a.id,
    status: a.status,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt,
    gradedAt: a.gradedAt,
    candidate: a.user,
    gradedBy: a.gradedBy,
    exam: a.exam,
    rawPercentage: a.rawPercentage,
    negativePercentage: a.negativePercentage,
    shortAnswerPending: a.answers.filter(
      (ans) => ans.question.type === 'SHORT_ANSWER' && ans.manualScore === null && ans.textAnswer,
    ).length,
  }));
}

async function gradeAnswer({ attemptId, questionId, graderUser, manualScore, graderNote, finalizeAttempt, req }) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { exam: true },
  });

  if (!attempt) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }

  if (!graderUser.isAdmin && graderUser.fieldId && attempt.exam.fieldId !== Number(graderUser.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only grade submissions within your assigned field.');
  }

  const orderedIds = Array.isArray(attempt.questionOrder) && attempt.questionOrder.length > 0
    ? attempt.questionOrder.map(Number)
    : null;

  let belongs = false;
  if (orderedIds) {
    belongs = orderedIds.includes(Number(questionId));
  } else {
    const row = await prisma.examQuestion.findUnique({
      where: {
        examId_questionId: {
          examId: attempt.examId,
          questionId,
        },
      },
      select: { questionId: true },
    });
    belongs = Boolean(row);
  }
  if (!belongs) {
    throw new AppError(400, 'QUESTION_NOT_IN_EXAM', 'Question does not belong to this exam attempt.');
  }

  // NIST Static Separation of Duties (SoD): question/exam creator cannot grade their own official exam unless ADMIN
  if (attempt.exam.mode === 'OFFICIAL' && attempt.exam.createdById === graderUser.id && !graderUser.isAdmin) {
    throw new AppError(
      403,
      'SOD_CONFLICT_OF_INTEREST',
      'Separation of Duties rule: the creator of an official exam cannot grade its submissions.',
    );
  }

  await prisma.attemptAnswer.upsert({
    where: { attemptId_questionId: { attemptId, questionId } },
    create: {
      attemptId,
      questionId,
      manualScore,
      graderNote: graderNote || null,
      isCorrect: manualScore >= 0.6,
      gradedAt: new Date(),
    },
    update: {
      manualScore,
      graderNote: graderNote ?? null,
      isCorrect: manualScore >= 0.6,
      gradedAt: new Date(),
    },
  });

  await prisma.examAttempt.update({
    where: { id: attemptId },
    data: { gradedById: graderUser.id },
  });

  const recalculated = await finalizeAttemptEvaluation(attemptId, finalizeAttempt ? 'GRADED' : null);

  await logAudit({
    actorId: graderUser.id,
    action: 'GRADING_SUBMITTED',
    targetType: 'ExamAttempt',
    targetId: attemptId,
    req,
    metadata: { questionId, manualScore, finalizeAttempt },
  });

  return recalculated;
}

module.exports = {
  listGradingQueue,
  gradeAnswer,
};
