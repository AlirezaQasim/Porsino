const { prisma } = require('../config/db');
const { env } = require('../config/env');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_KINDS = new Set(['field', 'subject', 'group', 'question']);

function getRetentionDays(overrideDays = null) {
  const base = overrideDays !== null && overrideDays !== undefined ? Number(overrideDays) : env.archiveRetentionDays;
  if (!Number.isFinite(base)) return 14;
  return Math.min(14, Math.max(7, Math.round(base)));
}

function computeArchiveWindow(days = null) {
  const retentionDays = getRetentionDays(days);
  const archivedAt = new Date();
  const purgeAfter = new Date(archivedAt.getTime() + retentionDays * DAY_MS);
  return { archivedAt, purgeAfter, retentionDays };
}

function decorateArchiveMeta(row, viewerUser) {
  const nowMs = Date.now();
  const purgeMs = row.purgeAfter ? new Date(row.purgeAfter).getTime() : null;
  const remainingMs = purgeMs !== null ? Math.max(0, purgeMs - nowMs) : 0;
  const remainingDays = purgeMs !== null ? Math.ceil(remainingMs / DAY_MS) : 0;
  const isExpired = purgeMs !== null ? purgeMs <= nowMs : false;
  const canPhysicalDelete = Boolean(viewerUser?.isAdmin || isExpired);

  return {
    archivedAt: row.archivedAt,
    purgeAfter: row.purgeAfter,
    remainingDays,
    isExpired,
    canPhysicalDelete,
    archivedBy: row.archivedBy || null,
  };
}

function assertKind(kind) {
  if (!VALID_KINDS.has(kind)) {
    throw new AppError(400, 'INVALID_ARCHIVE_KIND', `Invalid archive type: ${kind}.`);
  }
}

function assertFieldAccess(targetFieldId, user) {
  if (user && !user.isAdmin && user.fieldId && Number(user.fieldId) !== Number(targetFieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only manage items within your assigned field.');
  }
}

function assertCanPhysicalDelete(archivedRow, user) {
  if (user?.isAdmin) return;
  if (!archivedRow.archivedAt) {
    throw new AppError(
      403,
      'ADMIN_ONLY_PHYSICAL_DELETE',
      'Only system administrators can physically delete active records. Please archive this item first.',
    );
  }
  const purgeMs = archivedRow.purgeAfter ? new Date(archivedRow.purgeAfter).getTime() : Infinity;
  if (purgeMs > Date.now()) {
    const remainingDays = Math.ceil((purgeMs - Date.now()) / DAY_MS);
    throw new AppError(
      403,
      'RETENTION_ACTIVE',
      `Retention period is still active (${remainingDays} days remaining). Only system administrators can delete before expiry.`,
      { purgeAfter: archivedRow.purgeAfter, remainingDays },
    );
  }
}

async function listArchive({ type = 'all', search = '' } = {}, user) {
  const fieldScope = user && !user.isAdmin && user.fieldId ? Number(user.fieldId) : null;
  const trimmed = String(search || '').trim();
  const includeFields = type === 'all' || type === 'field';
  const includeSubjects = type === 'all' || type === 'subject';
  const includeGroups = type === 'all' || type === 'group';
  const includeQuestions = type === 'all' || type === 'question';

  const archiverSelect = { select: { id: true, username: true, fullName: true, email: true } };

  const [fields, subjects, groups, questions] = await Promise.all([
    includeFields
      ? prisma.field.findMany({
          where: {
            archivedAt: { not: null },
            ...(fieldScope ? { id: fieldScope } : {}),
            ...(trimmed
              ? {
                  OR: [
                    { nameFa: { contains: trimmed, mode: 'insensitive' } },
                    { nameEn: { contains: trimmed, mode: 'insensitive' } },
                    { code: { contains: trimmed, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: { archivedAt: 'desc' },
          include: {
            archivedBy: archiverSelect,
            _count: { select: { questions: true, questionGroups: true, subjects: true, exams: true, users: true } },
          },
        })
      : Promise.resolve([]),
    includeSubjects
      ? prisma.subject.findMany({
          where: {
            archivedAt: { not: null },
            ...(fieldScope ? { fieldId: fieldScope } : {}),
            ...(trimmed
              ? {
                  OR: [
                    { nameFa: { contains: trimmed, mode: 'insensitive' } },
                    { nameEn: { contains: trimmed, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: { archivedAt: 'desc' },
          include: {
            field: { select: { id: true, code: true, nameFa: true, nameEn: true, archivedAt: true } },
            archivedBy: archiverSelect,
            _count: { select: { questions: true } },
          },
        })
      : Promise.resolve([]),
    includeGroups
      ? prisma.questionGroup.findMany({
          where: {
            archivedAt: { not: null },
            ...(fieldScope ? { fieldId: fieldScope } : {}),
            ...(trimmed
              ? {
                  OR: [
                    { titleFa: { contains: trimmed, mode: 'insensitive' } },
                    { titleEn: { contains: trimmed, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: { archivedAt: 'desc' },
          include: {
            field: { select: { id: true, code: true, nameFa: true, nameEn: true, archivedAt: true } },
            archivedBy: archiverSelect,
            _count: { select: { questions: true, exams: true } },
          },
        })
      : Promise.resolve([]),
    includeQuestions
      ? prisma.question.findMany({
          where: {
            OR: [{ archivedAt: { not: null } }, { status: 'ARCHIVED' }],
            ...(fieldScope ? { fieldId: fieldScope } : {}),
            ...(trimmed
              ? {
                  AND: [
                    {
                      OR: [
                        { textFa: { contains: trimmed, mode: 'insensitive' } },
                        { textEn: { contains: trimmed, mode: 'insensitive' } },
                      ],
                    },
                  ],
                }
              : {}),
          },
          orderBy: [{ archivedAt: 'desc' }, { updatedAt: 'desc' }],
          take: 150,
          include: {
            field: { select: { id: true, code: true, nameFa: true, nameEn: true, archivedAt: true } },
            subject: { select: { id: true, nameFa: true, nameEn: true, archivedAt: true } },
            group: { select: { id: true, titleFa: true, titleEn: true, year: true, archivedAt: true } },
            archivedBy: archiverSelect,
            _count: { select: { attemptAnswers: true, examQuestions: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const mapRow = (row) => ({ ...row, ...decorateArchiveMeta(row, user) });
  const decoratedFields = fields.map(mapRow);
  const decoratedSubjects = subjects.map(mapRow);
  const decoratedGroups = groups.map(mapRow);
  const decoratedQuestions = questions.map((q) => {
    const meta = decorateArchiveMeta(q, user);
    const linkedToHistory = (q._count?.attemptAnswers || 0) > 0 || (q._count?.examQuestions || 0) > 0;
    return { ...q, ...meta, linkedToHistory };
  });

  const summary = {
    fields: decoratedFields.length,
    subjects: decoratedSubjects.length,
    groups: decoratedGroups.length,
    questions: decoratedQuestions.length,
    total:
      decoratedFields.length +
      decoratedSubjects.length +
      decoratedGroups.length +
      decoratedQuestions.length,
    expiredCount: [
      ...decoratedFields,
      ...decoratedSubjects,
      ...decoratedGroups,
      ...decoratedQuestions,
    ].filter((r) => r.isExpired).length,
  };

  return {
    retentionDays: getRetentionDays(),
    summary,
    fields: decoratedFields,
    subjects: decoratedSubjects,
    groups: decoratedGroups,
    questions: decoratedQuestions,
  };
}

async function archiveField(fieldId, actor, { includeChildren = true, retentionDays = null } = {}, req) {
  if (actor && !actor.isAdmin && actor.fieldId) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'Only system administrators or unrestricted designers can archive fields.');
  }

  const field = await prisma.field.findUnique({
    where: { id: fieldId },
    include: { _count: { select: { questions: true, questionGroups: true, subjects: true, exams: true } } },
  });
  if (!field) {
    throw new AppError(404, 'FIELD_NOT_FOUND', 'Academic field not found.');
  }
  if (field._count.exams > 0 && !actor?.isAdmin) {
    throw new AppError(
      409,
      'FIELD_IN_USE',
      `Cannot archive field while it has ${field._count.exams} exams.`,
      field._count,
    );
  }
  if (!includeChildren && (field._count.questions > 0 || field._count.questionGroups > 0)) {
    throw new AppError(
      409,
      'FIELD_IN_USE',
      `Field has linked records (${field._count.questions} questions, ${field._count.questionGroups} groups). Enable cascade archive or reassign them first.`,
      field._count,
    );
  }

  const win = computeArchiveWindow(retentionDays);
  const archiveData = {
    archivedAt: win.archivedAt,
    purgeAfter: win.purgeAfter,
    archivedById: actor?.id || null,
  };

  await prisma.$transaction([
    ...(includeChildren
      ? [
          prisma.question.updateMany({
            where: { fieldId, archivedAt: null },
            data: { ...archiveData, status: 'ARCHIVED' },
          }),
          prisma.questionGroup.updateMany({
            where: { fieldId, archivedAt: null },
            data: { ...archiveData, isActive: false },
          }),
          prisma.subject.updateMany({
            where: { fieldId, archivedAt: null },
            data: { ...archiveData, isActive: false },
          }),
        ]
      : []),
    prisma.field.update({
      where: { id: fieldId },
      data: { ...archiveData, isActive: false },
    }),
  ]);

  await logAudit({
    actorId: actor?.id || null,
    action: 'FIELD_ARCHIVED',
    targetType: 'Field',
    targetId: fieldId,
    req,
    metadata: { code: field.code, includeChildren, retentionDays: win.retentionDays, purgeAfter: win.purgeAfter },
  });

  return { archived: true, ...win };
}

async function archiveSubject(subjectId, actor, { includeChildren = true, retentionDays = null } = {}, req) {
  const subj = await prisma.subject.findUnique({
    where: { id: subjectId },
    include: { _count: { select: { questions: true } } },
  });
  if (!subj) {
    throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.');
  }
  assertFieldAccess(subj.fieldId, actor);

  if (!includeChildren && subj._count.questions > 0) {
    throw new AppError(
      409,
      'SUBJECT_IN_USE',
      `Subject has ${subj._count.questions} questions. Enable cascade archive or move them first.`,
      { questions: subj._count.questions },
    );
  }

  const win = computeArchiveWindow(retentionDays);
  const archiveData = {
    archivedAt: win.archivedAt,
    purgeAfter: win.purgeAfter,
    archivedById: actor?.id || null,
  };

  await prisma.$transaction([
    ...(includeChildren
      ? [
          prisma.question.updateMany({
            where: { subjectId, archivedAt: null },
            data: { ...archiveData, status: 'ARCHIVED' },
          }),
        ]
      : []),
    prisma.subject.update({
      where: { id: subjectId },
      data: { ...archiveData, isActive: false },
    }),
  ]);

  await logAudit({
    actorId: actor?.id || null,
    action: 'SUBJECT_ARCHIVED',
    targetType: 'Subject',
    targetId: subjectId,
    req,
    metadata: { fieldId: subj.fieldId, includeChildren, retentionDays: win.retentionDays },
  });

  return { archived: true, ...win };
}

async function archiveQuestionGroup(groupId, actor, { includeChildren = false, retentionDays = null } = {}, req) {
  const group = await prisma.questionGroup.findUnique({
    where: { id: groupId },
    include: { _count: { select: { questions: true } } },
  });
  if (!group) {
    throw new AppError(404, 'GROUP_NOT_FOUND', 'Question group not found.');
  }
  assertFieldAccess(group.fieldId, actor);

  const win = computeArchiveWindow(retentionDays);
  const archiveData = {
    archivedAt: win.archivedAt,
    purgeAfter: win.purgeAfter,
    archivedById: actor?.id || null,
  };

  await prisma.$transaction([
    ...(includeChildren
      ? [
          prisma.question.updateMany({
            where: { groupId, archivedAt: null },
            data: { ...archiveData, status: 'ARCHIVED' },
          }),
        ]
      : [
          prisma.question.updateMany({
            where: { groupId, archivedAt: null },
            data: { groupId: null },
          }),
        ]),
    prisma.questionGroup.update({
      where: { id: groupId },
      data: { ...archiveData, isActive: false },
    }),
  ]);

  await logAudit({
    actorId: actor?.id || null,
    action: 'QUESTION_GROUP_ARCHIVED',
    targetType: 'QuestionGroup',
    targetId: groupId,
    req,
    metadata: { fieldId: group.fieldId, includeChildren, retentionDays: win.retentionDays },
  });

  return {
    archived: true,
    archivedQuestionsCount: includeChildren ? group._count.questions : 0,
    ...win,
  };
}

async function archiveQuestion(questionId, actor, { retentionDays = null } = {}, req) {
  const q = await prisma.question.findUnique({ where: { id: questionId } });
  if (!q) {
    throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  }
  assertFieldAccess(q.fieldId, actor);

  const win = computeArchiveWindow(retentionDays);
  const updated = await prisma.question.update({
    where: { id: questionId },
    data: {
      status: 'ARCHIVED',
      archivedAt: win.archivedAt,
      purgeAfter: win.purgeAfter,
      archivedById: actor?.id || null,
    },
  });

  await logAudit({
    actorId: actor?.id || null,
    action: 'QUESTION_ARCHIVED',
    targetType: 'Question',
    targetId: questionId,
    req,
    metadata: { fieldId: q.fieldId, retentionDays: win.retentionDays, purgeAfter: win.purgeAfter },
  });

  return { archived: true, question: updated, ...win };
}

async function restoreArchivedItem(kind, id, actor, { targetStatus = 'PUBLISHED' } = {}, req) {
  assertKind(kind);
  const clearArchive = { archivedAt: null, purgeAfter: null, archivedById: null };

  if (kind === 'field') {
    if (actor && !actor.isAdmin && actor.fieldId) {
      throw new AppError(403, 'FIELD_SCOPE_DENIED', 'Only administrators or unrestricted designers can restore fields.');
    }
    const existing = await prisma.field.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'FIELD_NOT_FOUND', 'Field not found.');
    await prisma.field.update({ where: { id }, data: { ...clearArchive, isActive: true } });
  } else if (kind === 'subject') {
    const existing = await prisma.subject.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.');
    assertFieldAccess(existing.fieldId, actor);
    await prisma.$transaction([
      prisma.field.update({ where: { id: existing.fieldId }, data: { ...clearArchive, isActive: true } }),
      prisma.subject.update({ where: { id }, data: { ...clearArchive, isActive: true } }),
    ]);
  } else if (kind === 'group') {
    const existing = await prisma.questionGroup.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'GROUP_NOT_FOUND', 'Question group not found.');
    assertFieldAccess(existing.fieldId, actor);
    await prisma.$transaction([
      prisma.field.update({ where: { id: existing.fieldId }, data: { ...clearArchive, isActive: true } }),
      prisma.questionGroup.update({ where: { id }, data: { ...clearArchive, isActive: true } }),
    ]);
  } else if (kind === 'question') {
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
    assertFieldAccess(existing.fieldId, actor);
    const nextStatus = targetStatus === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    await prisma.$transaction([
      prisma.field.update({ where: { id: existing.fieldId }, data: { ...clearArchive, isActive: true } }),
      prisma.subject.update({ where: { id: existing.subjectId }, data: { ...clearArchive, isActive: true } }),
      ...(existing.groupId
        ? [prisma.questionGroup.update({ where: { id: existing.groupId }, data: { ...clearArchive, isActive: true } })]
        : []),
      prisma.question.update({ where: { id }, data: { ...clearArchive, status: nextStatus } }),
    ]);
  }

  await logAudit({
    actorId: actor?.id || null,
    action: `ARCHIVE_RESTORED_${kind.toUpperCase()}`,
    targetType: kind,
    targetId: id,
    req,
  });

  return { restored: true };
}

async function physicallyDeleteArchivedItem(kind, id, actor, req) {
  assertKind(kind);

  if (kind === 'question') {
    const q = await prisma.question.findUnique({
      where: { id },
      include: { _count: { select: { attemptAnswers: true, examQuestions: true } } },
    });
    if (!q) throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
    assertFieldAccess(q.fieldId, actor);
    assertCanPhysicalDelete(q, actor);
    if (q._count.attemptAnswers > 0 || q._count.examQuestions > 0) {
      throw new AppError(
        409,
        'LINKED_TO_EXAM_ATTEMPT',
        'This question is referenced by historical exams or report cards and cannot be physically deleted.',
        q._count,
      );
    }
    await prisma.question.delete({ where: { id } });
  } else if (kind === 'group') {
    const g = await prisma.questionGroup.findUnique({
      where: { id },
      include: {
        questions: { include: { _count: { select: { attemptAnswers: true, examQuestions: true } } } },
      },
    });
    if (!g) throw new AppError(404, 'GROUP_NOT_FOUND', 'Question group not found.');
    assertFieldAccess(g.fieldId, actor);
    assertCanPhysicalDelete(g, actor);

    const deletableQIds = [];
    const activeQIds = [];
    for (const q of g.questions) {
      if (!q.archivedAt && q.status !== 'ARCHIVED') {
        activeQIds.push(q.id);
      } else if (q._count.attemptAnswers === 0 && q._count.examQuestions === 0) {
        deletableQIds.push(q.id);
      }
    }
    if (activeQIds.length > 0 && !actor?.isAdmin) {
      throw new AppError(
        409,
        'GROUP_HAS_ACTIVE_QUESTIONS',
        `This group still contains ${activeQIds.length} active questions. Archive them first.`,
        { activeQuestions: activeQIds.length },
      );
    }

    await prisma.$transaction([
      ...(deletableQIds.length > 0 ? [prisma.question.deleteMany({ where: { id: { in: deletableQIds } } })] : []),
      prisma.questionGroup.delete({ where: { id } }),
    ]);
  } else if (kind === 'subject') {
    const s = await prisma.subject.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    if (!s) throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.');
    assertFieldAccess(s.fieldId, actor);
    assertCanPhysicalDelete(s, actor);
    if (s._count.questions > 0) {
      throw new AppError(
        409,
        'SUBJECT_IN_USE',
        `Subject still has ${s._count.questions} questions. Delete or reassign them first.`,
        { questions: s._count.questions },
      );
    }
    await prisma.subject.delete({ where: { id } });
  } else if (kind === 'field') {
    if (actor && !actor.isAdmin && actor.fieldId) {
      throw new AppError(403, 'FIELD_SCOPE_DENIED', 'Only system administrators or unrestricted designers can delete fields.');
    }
    const f = await prisma.field.findUnique({
      where: { id },
      include: {
        _count: { select: { exams: true, users: true } },
        questions: { include: { _count: { select: { attemptAnswers: true, examQuestions: true } } } },
        questionGroups: { select: { id: true, archivedAt: true } },
        subjects: { select: { id: true, archivedAt: true } },
      },
    });
    if (!f) throw new AppError(404, 'FIELD_NOT_FOUND', 'Field not found.');
    assertCanPhysicalDelete(f, actor);

    const linkedQuestions = f.questions.filter(
      (q) => q._count.attemptAnswers > 0 || q._count.examQuestions > 0,
    );
    const activeQuestions = f.questions.filter(
      (q) => !q.archivedAt && q.status !== 'ARCHIVED',
    );
    if (f._count.exams > 0 || linkedQuestions.length > 0 || activeQuestions.length > 0) {
      throw new AppError(
        409,
        'FIELD_IN_USE',
        `Cannot physically delete field (${activeQuestions.length} active questions, ${linkedQuestions.length} exam-linked questions, ${f._count.exams} exams). Archive them first.`,
        {
          questions: activeQuestions.length + linkedQuestions.length,
          questionGroups: f.questionGroups.length,
          exams: f._count.exams,
          users: f._count.users,
        },
      );
    }

    await prisma.$transaction([
      ...(f.questions.length > 0 ? [prisma.question.deleteMany({ where: { fieldId: id } })] : []),
      ...(f.questionGroups.length > 0 ? [prisma.questionGroup.deleteMany({ where: { fieldId: id } })] : []),
      prisma.field.delete({ where: { id } }),
    ]);
  }

  await logAudit({
    actorId: actor?.id || null,
    action: `ARCHIVE_PURGED_${kind.toUpperCase()}`,
    targetType: kind,
    targetId: id,
    req,
  });

  return { deleted: true };
}

/**
 * Deletes every archived record whose retention window (purgeAfter <= now) has elapsed
 * and which has no historical exam/attempt foreign-key constraints.
 */
async function purgeExpiredArchived({ actor = null, req = null } = {}) {
  const now = new Date();
  const fieldScope = actor && !actor.isAdmin && actor.fieldId ? Number(actor.fieldId) : null;

  const expiredQuestions = await prisma.question.findMany({
    where: {
      archivedAt: { not: null },
      purgeAfter: { lte: now },
      ...(fieldScope ? { fieldId: fieldScope } : {}),
    },
    include: { _count: { select: { attemptAnswers: true, examQuestions: true } } },
  });

  const qDeleteIds = expiredQuestions
    .filter((q) => q._count.attemptAnswers === 0 && q._count.examQuestions === 0)
    .map((q) => q.id);

  let deletedQuestions = 0;
  if (qDeleteIds.length > 0) {
    const res = await prisma.question.deleteMany({ where: { id: { in: qDeleteIds } } });
    deletedQuestions = res.count;
  }

  const expiredGroups = await prisma.questionGroup.findMany({
    where: {
      archivedAt: { not: null },
      purgeAfter: { lte: now },
      ...(fieldScope ? { fieldId: fieldScope } : {}),
    },
    select: { id: true },
  });
  let deletedGroups = 0;
  if (expiredGroups.length > 0) {
    const res = await prisma.questionGroup.deleteMany({
      where: { id: { in: expiredGroups.map((g) => g.id) } },
    });
    deletedGroups = res.count;
  }

  const expiredSubjects = await prisma.subject.findMany({
    where: {
      archivedAt: { not: null },
      purgeAfter: { lte: now },
      ...(fieldScope ? { fieldId: fieldScope } : {}),
      questions: { none: {} },
    },
    select: { id: true },
  });
  let deletedSubjects = 0;
  if (expiredSubjects.length > 0) {
    const res = await prisma.subject.deleteMany({
      where: { id: { in: expiredSubjects.map((s) => s.id) } },
    });
    deletedSubjects = res.count;
  }

  let deletedFields = 0;
  if (!fieldScope) {
    const expiredFields = await prisma.field.findMany({
      where: {
        archivedAt: { not: null },
        purgeAfter: { lte: now },
        questions: { none: {} },
        questionGroups: { none: {} },
        exams: { none: {} },
      },
      select: { id: true },
    });
    if (expiredFields.length > 0) {
      const res = await prisma.field.deleteMany({
        where: { id: { in: expiredFields.map((f) => f.id) } },
      });
      deletedFields = res.count;
    }
  }

  const skippedQuestions = expiredQuestions.length - deletedQuestions;
  const totalDeleted = deletedQuestions + deletedGroups + deletedSubjects + deletedFields;

  if (totalDeleted > 0 || actor) {
    await logAudit({
      actorId: actor?.id || null,
      action: 'ARCHIVE_AUTO_PURGED',
      targetType: 'Archive',
      targetId: `purged:${totalDeleted}`,
      req,
      metadata: { deletedQuestions, deletedGroups, deletedSubjects, deletedFields, skippedQuestions },
    });
  }

  return {
    deletedQuestions,
    deletedGroups,
    deletedSubjects,
    deletedFields,
    skippedQuestions,
    totalDeleted,
  };
}

module.exports = {
  getRetentionDays,
  computeArchiveWindow,
  listArchive,
  archiveField,
  archiveSubject,
  archiveQuestionGroup,
  archiveQuestion,
  restoreArchivedItem,
  physicallyDeleteArchivedItem,
  purgeExpiredArchived,
};
