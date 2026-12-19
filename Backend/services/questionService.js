const crypto = require('crypto');
const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { questionBodySchema } = require('../validators/examValidators');
const { logAudit } = require('../utils/audit');
const { parseOptionalPositiveInt } = require('../utils/params');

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

function parseCsvToQuestionObjects(csvText, defaultFieldId, defaultSubjectId, defaultGroupId = null) {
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
      groupId: record.groupId ? Number(record.groupId) : defaultGroupId || null,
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

function resolveEffectiveFieldId(queryFieldId, user) {
  if (user && !user.isAdmin && user.fieldId) {
    return Number(user.fieldId);
  }
  return parseOptionalPositiveInt(queryFieldId);
}

async function assertGroupMatchesField(groupId, fieldId) {
  if (!groupId) return;
  const group = await prisma.questionGroup.findUnique({
    where: { id: groupId },
    select: { id: true, fieldId: true },
  });
  if (!group) {
    throw new AppError(404, 'GROUP_NOT_FOUND', 'Question group not found.');
  }
  if (fieldId && group.fieldId !== Number(fieldId)) {
    throw new AppError(400, 'GROUP_FIELD_MISMATCH', 'Question group does not belong to the selected field.');
  }
}

async function listQuestionGroups(query = {}, user = null) {
  const where = {};
  const fieldId = resolveEffectiveFieldId(query.fieldId, user);
  if (fieldId) where.fieldId = fieldId;
  const year = parseOptionalPositiveInt(query.year);
  if (year) where.year = year;
  if (query.activeOnly === 'true') where.isActive = true;

  return prisma.questionGroup.findMany({
    where,
    orderBy: [{ year: 'desc' }, { id: 'desc' }],
    include: {
      field: { select: { id: true, code: true, slug: true, nameFa: true, nameEn: true } },
      createdBy: { select: { id: true, username: true, fullName: true } },
      _count: { select: { questions: true, exams: true } },
    },
  });
}

async function createQuestionGroup(data, user, req) {
  const fieldId = resolveEffectiveFieldId(data.fieldId, user);
  if (!user.isAdmin && user.fieldId && Number(data.fieldId) !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only create question groups for your assigned field.');
  }

  const slug =
    data.slug ||
    `group-${fieldId}-${data.year}-${crypto.randomBytes(3).toString('hex')}`;

  const created = await prisma.questionGroup.create({
    data: {
      slug,
      fieldId,
      createdById: user.id,
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      descriptionFa: data.descriptionFa || null,
      descriptionEn: data.descriptionEn || null,
      year: data.year,
      examDateLabelFa: data.examDateLabelFa || null,
      examDateLabelEn: data.examDateLabelEn || null,
      examDate: data.examDate ? new Date(data.examDate) : null,
      isActive: data.isActive ?? true,
    },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      _count: { select: { questions: true, exams: true } },
    },
  });

  await logAudit({
    actorId: user.id,
    action: 'QUESTION_GROUP_CREATED',
    targetType: 'QuestionGroup',
    targetId: created.id,
    req,
    metadata: { fieldId, year: data.year },
  });

  return created;
}

async function updateQuestionGroup(groupId, data, user, req) {
  const existing = await prisma.questionGroup.findUnique({ where: { id: groupId } });
  if (!existing) {
    throw new AppError(404, 'GROUP_NOT_FOUND', 'Question group not found.');
  }
  if (!user.isAdmin && user.fieldId && existing.fieldId !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot modify question groups from another field.');
  }

  const updated = await prisma.questionGroup.update({
    where: { id: groupId },
    data: {
      ...(data.titleFa !== undefined ? { titleFa: data.titleFa } : {}),
      ...(data.titleEn !== undefined ? { titleEn: data.titleEn } : {}),
      ...(data.descriptionFa !== undefined ? { descriptionFa: data.descriptionFa } : {}),
      ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
      ...(data.year !== undefined ? { year: data.year } : {}),
      ...(data.examDateLabelFa !== undefined ? { examDateLabelFa: data.examDateLabelFa } : {}),
      ...(data.examDateLabelEn !== undefined ? { examDateLabelEn: data.examDateLabelEn } : {}),
      ...(data.examDate !== undefined ? { examDate: data.examDate ? new Date(data.examDate) : null } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      _count: { select: { questions: true, exams: true } },
    },
  });

  await logAudit({
    actorId: user.id,
    action: 'QUESTION_GROUP_UPDATED',
    targetType: 'QuestionGroup',
    targetId: groupId,
    req,
  });

  return updated;
}

async function listQuestions(query = {}, user = null) {
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(query.limit || 20)));
  const where = {};

  const effectiveFieldId = resolveEffectiveFieldId(query.fieldId, user);
  if (effectiveFieldId) where.fieldId = effectiveFieldId;
  const subjectId = parseOptionalPositiveInt(query.subjectId);
  if (subjectId) where.subjectId = subjectId;
  const topicId = parseOptionalPositiveInt(query.topicId);
  if (topicId) where.topicId = topicId;
  if (query.groupId) {
    if (query.groupId === 'none') {
      where.groupId = null;
    } else {
      const groupId = parseOptionalPositiveInt(query.groupId);
      if (groupId) where.groupId = groupId;
    }
  }
  if (query.difficulty) where.difficulty = query.difficulty;
  const year = parseOptionalPositiveInt(query.year);
  if (year) where.year = year;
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
        field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
        subject: { select: { id: true, nameFa: true, nameEn: true } },
        topic: { select: { id: true, nameFa: true, nameEn: true } },
        group: {
          select: {
            id: true,
            titleFa: true,
            titleEn: true,
            year: true,
            examDateLabelFa: true,
            examDateLabelEn: true,
          },
        },
        createdBy: { select: { id: true, username: true } },
      },
    }),
  ]);

  return { total, page, limit, items };
}

async function createQuestion(data, actor, req) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;
  if (user && !user.isAdmin && user.fieldId && Number(data.fieldId) !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only add questions to your assigned field.');
  }
  if (data.groupId) {
    await assertGroupMatchesField(data.groupId, data.fieldId);
  }

  const created = await prisma.question.create({
    data: {
      ...data,
      createdById: actorId,
    },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      subject: { select: { id: true, nameFa: true, nameEn: true } },
      topic: { select: { id: true, nameFa: true, nameEn: true } },
      group: { select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true } },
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

async function updateQuestion(questionId, data, actor, req) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;

  const existing = await prisma.question.findUnique({ where: { id: questionId } });
  if (!existing) {
    throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  }
  if (user && !user.isAdmin && user.fieldId) {
    if (existing.fieldId !== Number(user.fieldId)) {
      throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot modify questions from another field.');
    }
    if (data.fieldId !== undefined && Number(data.fieldId) !== Number(user.fieldId)) {
      throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot move questions to another field.');
    }
  }

  const targetFieldId = data.fieldId !== undefined ? Number(data.fieldId) : existing.fieldId;
  if (data.groupId) {
    await assertGroupMatchesField(data.groupId, targetFieldId);
  }

  const updated = await prisma.question.update({
    where: { id: questionId },
    data,
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      subject: { select: { id: true, nameFa: true, nameEn: true } },
      topic: { select: { id: true, nameFa: true, nameEn: true } },
      group: { select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true } },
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

async function archiveOrDeleteQuestion(questionId, actor, req) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;

  const existing = await prisma.question.findUnique({
    where: { id: questionId },
    include: { _count: { select: { attemptAnswers: true, examQuestions: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  }
  if (user && !user.isAdmin && user.fieldId && existing.fieldId !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot archive or delete questions from another field.');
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

async function bulkImportQuestions(
  { questions, csvText, defaultFieldId, defaultSubjectId, defaultGroupId = null },
  actor,
  req,
) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;
  const scopedFieldId = resolveEffectiveFieldId(defaultFieldId, user);

  const rawItems = questions && questions.length > 0
    ? questions.map((item) => ({
        ...item,
        groupId: item.groupId ?? defaultGroupId ?? null,
      }))
    : parseCsvToQuestionObjects(csvText, scopedFieldId || defaultFieldId, defaultSubjectId, defaultGroupId);

  const items = rawItems.map((item) => ({
    ...item,
    ...(user && !user.isAdmin && user.fieldId ? { fieldId: Number(user.fieldId) } : {}),
  }));

  if (defaultGroupId) {
    await assertGroupMatchesField(
      defaultGroupId,
      user && !user.isAdmin && user.fieldId ? Number(user.fieldId) : undefined,
    );
  }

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
    metadata: { count: created.length, groupId: defaultGroupId || null },
  });

  return { importedCount: created.length };
}

module.exports = {
  listQuestionGroups,
  createQuestionGroup,
  updateQuestionGroup,
  listQuestions,
  createQuestion,
  updateQuestion,
  archiveOrDeleteQuestion,
  bulkImportQuestions,
};
