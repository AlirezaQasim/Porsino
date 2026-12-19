const crypto = require('crypto');
const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');
const {
  archiveField,
  archiveSubject,
  physicallyDeleteArchivedItem,
} = require('./archiveService');

function toSlug(input, fallbackPrefix) {
  const cleaned = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  if (cleaned.length >= 2) return cleaned;
  return `${fallbackPrefix}-${crypto.randomBytes(3).toString('hex')}`;
}

function assertCanManageFields(actor) {
  if (actor && !actor.isAdmin && actor.fieldId) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'Only system administrators or unrestricted designers can manage fields.');
  }
}

async function listTaxonomy() {
  const fields = await prisma.field.findMany({
    where: { isActive: true, archivedAt: null },
    orderBy: { id: 'asc' },
    include: {
      _count: {
        select: {
          questions: { where: { archivedAt: null } },
          questionGroups: { where: { archivedAt: null } },
          exams: true,
          users: true,
        },
      },
      subjects: {
        where: { isActive: true, archivedAt: null },
        orderBy: { sortOrder: 'asc' },
        include: {
          topics: {
            orderBy: { id: 'asc' },
            include: {
              _count: {
                select: {
                  questions: { where: { status: 'PUBLISHED', archivedAt: null } },
                },
              },
            },
          },
          _count: {
            select: {
              questions: { where: { archivedAt: null } },
            },
          },
        },
      },
    },
  });

  // Fetch published counts per subject for exam builder accuracy
  const publishedCounts = await prisma.question.groupBy({
    by: ['subjectId'],
    where: { status: 'PUBLISHED', archivedAt: null },
    _count: { _all: true },
  });
  const pubMap = new Map(publishedCounts.map((row) => [row.subjectId, row._count._all]));

  return fields.map((f) => ({
    id: f.id,
    slug: f.slug,
    code: f.code,
    nameFa: f.nameFa,
    nameEn: f.nameEn,
    descriptionFa: f.descriptionFa,
    descriptionEn: f.descriptionEn,
    counts: f._count,
    subjects: f.subjects.map((s) => ({
      id: s.id,
      slug: s.slug,
      nameFa: s.nameFa,
      nameEn: s.nameEn,
      coefficient: s.coefficient,
      defaultQuestionCount: s.defaultQuestionCount,
      questionCount: pubMap.get(s.id) || 0,
      totalQuestionCount: s._count.questions,
      topics: s.topics.map((t) => ({
        id: t.id,
        slug: t.slug,
        nameFa: t.nameFa,
        nameEn: t.nameEn,
        questionCount: t._count.questions,
      })),
    })),
  }));
}

async function createField(data, actor, req) {
  assertCanManageFields(actor);

  const code = String(data.code).trim();
  const existingCode = await prisma.field.findUnique({ where: { code }, select: { id: true } });
  if (existingCode) {
    throw new AppError(409, 'FIELD_CODE_EXISTS', 'A field with this code already exists.');
  }

  let slug = data.slug ? toSlug(data.slug, 'field') : toSlug(`${data.nameEn}-${code}`, 'field');
  const existingSlug = await prisma.field.findUnique({ where: { slug }, select: { id: true } });
  if (existingSlug) {
    slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  }

  const initialSubjectFa = data.initialSubjectFa ? data.initialSubjectFa.trim() : '';
  const initialSubjectEn = data.initialSubjectEn ? data.initialSubjectEn.trim() : '';

  const created = await prisma.$transaction(async (tx) => {
    const field = await tx.field.create({
      data: {
        slug,
        code,
        nameFa: data.nameFa.trim(),
        nameEn: data.nameEn.trim(),
        descriptionFa: data.descriptionFa || null,
        descriptionEn: data.descriptionEn || null,
        isActive: true,
      },
    });

    if (initialSubjectFa) {
      await tx.subject.create({
        data: {
          fieldId: field.id,
          slug: toSlug(initialSubjectEn || 'general', 'subject'),
          nameFa: initialSubjectFa,
          nameEn: initialSubjectEn || initialSubjectFa,
          coefficient: data.initialSubjectCoefficient || 2,
          defaultQuestionCount: 15,
          sortOrder: 1,
          isActive: true,
        },
      });
    }

    return tx.field.findUnique({
      where: { id: field.id },
      include: {
        subjects: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
  });

  await logAudit({
    actorId: actor?.id || null,
    action: 'FIELD_CREATED',
    targetType: 'Field',
    targetId: created.id,
    req,
    metadata: { code: created.code, slug: created.slug },
  });

  return created;
}

async function updateField(fieldId, data, actor, req) {
  assertCanManageFields(actor);

  const existing = await prisma.field.findUnique({ where: { id: fieldId } });
  if (!existing) {
    throw new AppError(404, 'FIELD_NOT_FOUND', 'Academic field not found.');
  }

  if (data.code !== undefined && data.code.trim() !== existing.code) {
    const conflict = await prisma.field.findUnique({
      where: { code: data.code.trim() },
      select: { id: true },
    });
    if (conflict && conflict.id !== fieldId) {
      throw new AppError(409, 'FIELD_CODE_EXISTS', 'A field with this code already exists.');
    }
  }

  const updated = await prisma.field.update({
    where: { id: fieldId },
    data: {
      ...(data.code !== undefined ? { code: data.code.trim() } : {}),
      ...(data.nameFa !== undefined ? { nameFa: data.nameFa.trim() } : {}),
      ...(data.nameEn !== undefined ? { nameEn: data.nameEn.trim() } : {}),
      ...(data.descriptionFa !== undefined ? { descriptionFa: data.descriptionFa } : {}),
      ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
    },
  });

  await logAudit({
    actorId: actor?.id || null,
    action: 'FIELD_UPDATED',
    targetType: 'Field',
    targetId: fieldId,
    req,
    metadata: { code: updated.code },
  });

  return updated;
}

async function deleteField(fieldId, actor, req, { mode = 'archive', includeChildren = true, retentionDays = null } = {}) {
  assertCanManageFields(actor);

  if (mode === 'permanent') {
    if (!actor?.isAdmin) {
      throw new AppError(
        403,
        'ADMIN_ONLY_PHYSICAL_DELETE',
        'Only system administrators can physically delete active fields. Please archive first.',
      );
    }
    return physicallyDeleteArchivedItem('field', fieldId, actor, req);
  }

  return archiveField(fieldId, actor, { includeChildren, retentionDays }, req);
}

async function createSubject(fieldId, data, actor, req) {
  const field = await prisma.field.findUnique({ where: { id: fieldId }, select: { id: true } });
  if (!field) {
    throw new AppError(404, 'FIELD_NOT_FOUND', 'Academic field not found.');
  }

  if (actor && !actor.isAdmin && actor.fieldId && Number(actor.fieldId) !== Number(fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You can only add subjects to your assigned field.');
  }

  const nameFa = data.nameFa.trim();
  const nameEn = data.nameEn && data.nameEn.trim() ? data.nameEn.trim() : nameFa;
  let slug = toSlug(nameEn, 'subject');
  const existingSlug = await prisma.subject.findUnique({
    where: { fieldId_slug: { fieldId, slug } },
    select: { id: true },
  });
  if (existingSlug) {
    slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  }

  const maxSort = await prisma.subject.aggregate({
    where: { fieldId },
    _max: { sortOrder: true },
  });

  const subject = await prisma.subject.create({
    data: {
      fieldId,
      slug,
      nameFa,
      nameEn,
      coefficient: data.coefficient || 1,
      defaultQuestionCount: data.defaultQuestionCount || 15,
      sortOrder: (maxSort._max.sortOrder || 0) + 1,
      isActive: true,
    },
  });

  await logAudit({
    actorId: actor?.id || null,
    action: 'SUBJECT_CREATED',
    targetType: 'Subject',
    targetId: subject.id,
    req,
    metadata: { fieldId, nameFa: subject.nameFa },
  });

  return subject;
}

async function updateSubject(subjectId, data, actor, req) {
  const existing = await prisma.subject.findUnique({ where: { id: subjectId } });
  if (!existing) {
    throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Subject not found.');
  }
  if (actor && !actor.isAdmin && actor.fieldId && existing.fieldId !== Number(actor.fieldId)) {
    throw new AppError(403, 'FIELD_SCOPE_DENIED', 'You cannot modify subjects from another field.');
  }

  const updated = await prisma.subject.update({
    where: { id: subjectId },
    data: {
      ...(data.nameFa !== undefined ? { nameFa: data.nameFa.trim() } : {}),
      ...(data.nameEn !== undefined ? { nameEn: data.nameEn.trim() } : {}),
      ...(data.coefficient !== undefined ? { coefficient: data.coefficient } : {}),
      ...(data.defaultQuestionCount !== undefined ? { defaultQuestionCount: data.defaultQuestionCount } : {}),
    },
  });

  await logAudit({
    actorId: actor?.id || null,
    action: 'SUBJECT_UPDATED',
    targetType: 'Subject',
    targetId: subjectId,
    req,
  });

  return updated;
}

async function deleteSubject(subjectId, actor, req, { mode = 'archive', includeChildren = true, retentionDays = null } = {}) {
  if (mode === 'permanent') {
    if (!actor?.isAdmin) {
      throw new AppError(
        403,
        'ADMIN_ONLY_PHYSICAL_DELETE',
        'Only system administrators can physically delete active subjects. Please archive first.',
      );
    }
    return physicallyDeleteArchivedItem('subject', subjectId, actor, req);
  }

  return archiveSubject(subjectId, actor, { includeChildren, retentionDays }, req);
}

module.exports = {
  listTaxonomy,
  createField,
  updateField,
  deleteField,
  createSubject,
  updateSubject,
  deleteSubject,
};
