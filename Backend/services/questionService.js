const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { questionBodySchema } = require('../validators/examValidators');
const { logAudit } = require('../utils/audit');

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvToQuestionObjects(csvText, defaultFieldId, defaultSubjectId) {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new AppError(400, 'INVALID_CSV', 'CSV must include header row and at least one question row.');
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] !== undefined ? cols[idx] : '';
    });

    const parsed = questionBodySchema.parse({
      fieldId: Number(record.fieldId || defaultFieldId),
      subjectId: Number(record.subjectId || defaultSubjectId),
      topicId: record.topicId ? Number(record.topicId) : null,
      type: record.type || 'MCQ',
      textFa: record.textFa,
      textEn: record.textEn || null,
      optionA: record.optionA || null,
      optionB: record.optionB || null,
      optionC: record.optionC || null,
      optionD: record.optionD || null,
      optionAEn: record.optionAEn || null,
      optionBEn: record.optionBEn || null,
      optionCEn: record.optionCEn || null,
      optionDEn: record.optionDEn || null,
      correctOption: record.correctOption ? record.correctOption.toUpperCase() : null,
      sampleAnswerFa: record.sampleAnswerFa || null,
      explanationFa: record.explanationFa,
      explanationEn: record.explanationEn || null,
      difficulty: (record.difficulty || 'MEDIUM').toUpperCase(),
      year: Number(record.year || 1403),
      sourceRef: record.sourceRef || null,
      status: (record.status || 'PUBLISHED').toUpperCase(),
    });
    rows.push(parsed);
  }
  return rows;
}

async function listQuestions(query = {}) {
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(query.limit || 20)));
  const where = {};

  if (query.fieldId) where.fieldId = Number(query.fieldId);
  if (query.subjectId) where.subjectId = Number(query.subjectId);
  if (query.topicId) where.topicId = Number(query.topicId);
  if (query.difficulty) where.difficulty = query.difficulty;
  if (query.year) where.year = Number(query.year);
  if (query.type) where.type = query.type;
  if (query.status) where.status = query.status;
  if (query.search) {
    where.OR = [
      { textFa: { contains: query.search, mode: 'insensitive' } },
      { textEn: { contains: query.search, mode: 'insensitive' } },
      { sourceRef: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ year: 'desc' }, { id: 'desc' }],
      include: {
        field: { select: { id: true, nameFa: true, nameEn: true } },
        subject: { select: { id: true, nameFa: true, nameEn: true } },
        topic: { select: { id: true, nameFa: true, nameEn: true } },
        createdBy: { select: { id: true, username: true } },
      },
    }),
  ]);

  return { total, page, limit, items };
}

async function createQuestion(data, actorId, req) {
  const created = await prisma.question.create({
    data: {
      ...data,
      createdById: actorId,
    },
    include: {
      field: { select: { id: true, nameFa: true, nameEn: true } },
      subject: { select: { id: true, nameFa: true, nameEn: true } },
      topic: { select: { id: true, nameFa: true, nameEn: true } },
    },
  });

  await logAudit({
    actorId,
    action: 'QUESTION_CREATED',
    targetType: 'Question',
    targetId: created.id,
    req,
  });

  return created;
}

async function updateQuestion(questionId, data, actorId, req) {
  const existing = await prisma.question.findUnique({ where: { id: questionId } });
  if (!existing) {
    throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  }

  const updated = await prisma.question.update({
    where: { id: questionId },
    data,
    include: {
      field: { select: { id: true, nameFa: true, nameEn: true } },
      subject: { select: { id: true, nameFa: true, nameEn: true } },
      topic: { select: { id: true, nameFa: true, nameEn: true } },
    },
  });

  await logAudit({
    actorId,
    action: 'QUESTION_UPDATED',
    targetType: 'Question',
    targetId: questionId,
    req,
  });

  return updated;
}

async function archiveOrDeleteQuestion(questionId, actorId, req) {
  const existing = await prisma.question.findUnique({
    where: { id: questionId },
    include: { _count: { select: { attemptAnswers: true, examQuestions: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  }

  if (existing._count.attemptAnswers > 0 || existing._count.examQuestions > 0) {
    const archived = await prisma.question.update({
      where: { id: questionId },
      data: { status: 'ARCHIVED' },
    });
    await logAudit({
      actorId,
      action: 'QUESTION_ARCHIVED',
      targetType: 'Question',
      targetId: questionId,
      req,
    });
    return { archived: true, question: archived };
  }

  await prisma.question.delete({ where: { id: questionId } });
  await logAudit({
    actorId,
    action: 'QUESTION_DELETED',
    targetType: 'Question',
    targetId: questionId,
    req,
  });
  return { deleted: true };
}

async function bulkImportQuestions({ questions, csvText, defaultFieldId, defaultSubjectId }, actorId, req) {
  const items = questions && questions.length > 0
    ? questions
    : parseCsvToQuestionObjects(csvText, defaultFieldId, defaultSubjectId);

  const created = await prisma.$transaction(
    items.map((item) =>
      prisma.question.create({
        data: {
          ...item,
          createdById: actorId,
        },
      }),
    ),
  );

  await logAudit({
    actorId,
    action: 'QUESTIONS_BULK_IMPORTED',
    targetType: 'Question',
    targetId: `batch:${created.length}`,
    req,
    metadata: { count: created.length },
  });

  return { importedCount: created.length };
}

module.exports = {
  listQuestions,
  createQuestion,
  updateQuestion,
  archiveOrDeleteQuestion,
  bulkImportQuestions,
};
