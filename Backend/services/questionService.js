const crypto = require('crypto');
const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { questionBodySchema } = require('../validators/examValidators');
const { logAudit } = require('../utils/audit');
const { parseOptionalPositiveInt } = require('../utils/params');
const {
  computeArchiveWindow,
  archiveQuestionGroup,
  archiveQuestion,
  physicallyDeleteArchivedItem,
} = require('./archiveService');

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
  const where = { archivedAt: null };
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
      _count: { select: { questions: { where: { archivedAt: null } }, exams: true } },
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
  if (data.fieldId !== undefined) {
    if (!user.isAdmin && user.fieldId && Number(data.fieldId) !== Number(user.fieldId)) {
      throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot move a question group to another field.');
    }
    const targetField = await prisma.field.findUnique({ where: { id: Number(data.fieldId) }, select: { id: true } });
    if (!targetField) {
      throw new AppError(404, 'FIELD_NOT_FOUND', 'Target field not found.');
    }
  }

  const updated = await prisma.questionGroup.update({
    where: { id: groupId },
    data: {
      ...(data.fieldId !== undefined ? { fieldId: Number(data.fieldId) } : {}),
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

async function deleteQuestionGroup(
  groupId,
  user,
  { mode = 'archive', deleteQuestions = false, retentionDays = null } = {},
  req,
) {
  if (mode === 'permanent') {
    if (!user?.isAdmin) {
      throw new AppError(
        403,
        'ADMIN_ONLY_PHYSICAL_DELETE',
        'Only system administrators can physically delete active question groups. Please archive first.',
      );
    }
    return physicallyDeleteArchivedItem('group', groupId, user, req);
  }

  return archiveQuestionGroup(
    groupId,
    user,
    { includeChildren: deleteQuestions, retentionDays },
    req,
  );
}

async function listQuestions(query = {}, user = null) {
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit || 50)));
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
  if (query.status) {
    where.status = query.status;
  } else if (query.excludeArchived === 'true') {
    where.status = { not: 'ARCHIVED' };
    where.archivedAt = null;
  }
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

async function getQuestionById(questionId, user = null) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: {
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      subject: { select: { id: true, nameFa: true, nameEn: true } },
      topic: { select: { id: true, nameFa: true, nameEn: true } },
      group: { select: { id: true, titleFa: true, titleEn: true, year: true, examDateLabelFa: true, examDateLabelEn: true } },
    },
  });
  if (!question) {
    throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  }
  if (user && !user.isAdmin && user.fieldId && question.fieldId !== Number(user.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot access questions from another field.');
  }
  return question;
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
  if (data.subjectId !== undefined || data.fieldId !== undefined) {
    const targetSubjectId = data.subjectId !== undefined ? Number(data.subjectId) : existing.subjectId;
    const subj = await prisma.subject.findUnique({
      where: { id: targetSubjectId },
      select: { id: true, fieldId: true },
    });
    if (!subj || subj.fieldId !== targetFieldId) {
      throw new AppError(400, 'SUBJECT_FIELD_MISMATCH', 'Selected subject does not belong to the selected field.');
    }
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

async function archiveOrDeleteQuestion(
  questionId,
  actor,
  req,
  { mode = 'archive', retentionDays = null } = {},
) {
  const user = typeof actor === 'object' ? actor : null;

  if (mode === 'permanent') {
    if (!user?.isAdmin) {
      throw new AppError(
        403,
        'ADMIN_ONLY_PHYSICAL_DELETE',
        'Only system administrators can physically delete active questions. Please archive first.',
      );
    }
    return physicallyDeleteArchivedItem('question', questionId, user, req);
  }

  return archiveQuestion(questionId, user, { retentionDays }, req);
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

async function bulkDeleteQuestions(
  { questionIds, groupId, fieldId, year, onlyArchived = false, mode = 'archive', retentionDays = null },
  actor,
  req,
) {
  const actorId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;

  if (mode === 'permanent' && !user?.isAdmin) {
    throw new AppError(
      403,
      'ADMIN_ONLY_PHYSICAL_DELETE',
      'Only system administrators can physically delete questions in bulk. Please archive them first.',
    );
  }

  const where = {};
  if (user && !user.isAdmin && user.fieldId) {
    where.fieldId = Number(user.fieldId);
  } else if (fieldId) {
    where.fieldId = Number(fieldId);
  }

  if (questionIds && questionIds.length > 0) {
    where.id = { in: questionIds.map(Number) };
  }
  if (groupId === 'none') {
    where.groupId = null;
  } else if (groupId) {
    where.groupId = Number(groupId);
  }
  if (year) {
    where.year = Number(year);
  }
  if (onlyArchived) {
    where.status = 'ARCHIVED';
  } else if (mode === 'archive') {
    where.archivedAt = null;
  }

  if (
    !where.id &&
    where.groupId === undefined &&
    !where.year &&
    !onlyArchived
  ) {
    throw new AppError(400, 'SELECTOR_REQUIRED', 'Specify questionIds, groupId, year, or onlyArchived.');
  }

  const matched = await prisma.question.findMany({
    where,
    include: { _count: { select: { attemptAnswers: true, examQuestions: true } } },
  });

  if (matched.length === 0) {
    return { matchedCount: 0, deletedCount: 0, archivedCount: 0 };
  }

  const win = computeArchiveWindow(retentionDays);
  let deletableIds = [];
  let archivableIds = [];

  if (mode === 'permanent') {
    for (const q of matched) {
      if (q._count.attemptAnswers === 0 && q._count.examQuestions === 0) {
        deletableIds.push(q.id);
      } else {
        archivableIds.push(q.id);
      }
    }
  } else {
    archivableIds = matched.map((q) => q.id);
  }

  await prisma.$transaction([
    ...(deletableIds.length > 0
      ? [prisma.question.deleteMany({ where: { id: { in: deletableIds } } })]
      : []),
    ...(archivableIds.length > 0
      ? [
          prisma.question.updateMany({
            where: { id: { in: archivableIds } },
            data: {
              status: 'ARCHIVED',
              archivedAt: win.archivedAt,
              purgeAfter: win.purgeAfter,
              archivedById: actorId,
            },
          }),
        ]
      : []),
  ]);

  await logAudit({
    actorId,
    action: mode === 'permanent' ? 'QUESTIONS_BULK_DELETED' : 'QUESTIONS_BULK_ARCHIVED',
    targetType: 'Question',
    targetId: `batch:${matched.length}`,
    req,
    metadata: {
      mode,
      groupId: groupId ?? null,
      fieldId: where.fieldId ?? null,
      year: year ?? null,
      onlyArchived,
      retentionDays: win.retentionDays,
      deletedCount: deletableIds.length,
      archivedCount: archivableIds.length,
    },
  });

  return {
    matchedCount: matched.length,
    deletedCount: deletableIds.length,
    archivedCount: archivableIds.length,
    retentionDays: win.retentionDays,
    purgeAfter: win.purgeAfter,
  };
}

module.exports = {
  listQuestionGroups,
  createQuestionGroup,
  updateQuestionGroup,
  deleteQuestionGroup,
  listQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  archiveOrDeleteQuestion,
  bulkImportQuestions,
  bulkDeleteQuestions,
};
