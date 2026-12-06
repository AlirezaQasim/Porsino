const { prisma } = require('../config/db');

async function listTaxonomy() {
  const fields = await prisma.field.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
    include: {
      subjects: {
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        include: {
          topics: {
            orderBy: { id: 'asc' },
            include: {
              _count: {
                select: {
                  questions: { where: { status: 'PUBLISHED' } },
                },
              },
            },
          },
          _count: {
            select: {
              questions: { where: { status: 'PUBLISHED' } },
            },
          },
        },
      },
    },
  });

  return fields.map((f) => ({
    id: f.id,
    slug: f.slug,
    code: f.code,
    nameFa: f.nameFa,
    nameEn: f.nameEn,
    descriptionFa: f.descriptionFa,
    descriptionEn: f.descriptionEn,
    subjects: f.subjects.map((s) => ({
      id: s.id,
      slug: s.slug,
      nameFa: s.nameFa,
      nameEn: s.nameEn,
      coefficient: s.coefficient,
      defaultQuestionCount: s.defaultQuestionCount,
      questionCount: s._count.questions,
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

module.exports = { listTaxonomy };
