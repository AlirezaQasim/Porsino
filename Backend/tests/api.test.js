const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../app');
const { prisma } = require('../config/db');
const { parsePositiveInt, parseOptionalPositiveInt } = require('../utils/params');
const questionService = require('../services/questionService');
const examService = require('../services/examService');
const gradingService = require('../services/gradingService');
const ticketService = require('../services/ticketService');
const taxonomyService = require('../services/taxonomyService');
const archiveService = require('../services/archiveService');

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function patchMethod(target, key, impl, restores) {
  const original = target[key];
  target[key] = impl;
  restores.push(() => {
    target[key] = original;
  });
}

test('parsePositiveInt and parseOptionalPositiveInt reject invalid inputs', () => {
  assert.equal(parsePositiveInt('42', 'id'), 42);
  assert.equal(parsePositiveInt(7, 'id'), 7);
  for (const bad of ['0', '-5', 'abc', '12.5', '12abc', '', null, undefined]) {
    assert.throws(() => parsePositiveInt(bad, 'id'), (err) => err.statusCode === 400 && err.code === 'INVALID_ID');
  }

  assert.equal(parseOptionalPositiveInt('15'), 15);
  assert.equal(parseOptionalPositiveInt('0'), undefined);
  assert.equal(parseOptionalPositiveInt('abc'), undefined);
  assert.equal(parseOptionalPositiveInt(''), undefined);
});

test('HTTP routes handle health, malformed JSON, auth guard, and 404 properly', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.success, true);
    assert.equal(healthBody.service, 'Porsino API');

    const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"identifier": bad}',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.code, 'INVALID_JSON');

    const notifRes = await fetch(`${baseUrl}/api/notifications`);
    assert.equal(notifRes.status, 401);

    const attemptRes = await fetch(`${baseUrl}/api/exams/attempts/abc`);
    assert.equal(attemptRes.status, 401);

    const notFoundRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
    const notFoundBody = await notFoundRes.json();
    assert.equal(notFoundBody.code, 'ROUTE_NOT_FOUND');
  });
});

test('questionService enforces field scope on update and archive/delete', async () => {
  const restores = [];
  try {
    patchMethod(
      prisma.question,
      'findUnique',
      async () => ({ id: 10, fieldId: 2, _count: { attemptAnswers: 0, examQuestions: 0 } }),
      restores,
    );

    const designer = { id: 5, isAdmin: false, fieldId: 1 };
    await assert.rejects(
      () => questionService.updateQuestion(10, { textFa: 'تغییر' }, designer, {}),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );
    await assert.rejects(
      () => questionService.archiveOrDeleteQuestion(10, designer, {}),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('examService enforces field scope and constrains createOfficialExam question lookup', async () => {
  const restores = [];
  let capturedQuestionWhere = null;
  try {
    const designerField1 = { id: 5, isAdmin: false, fieldId: 1 };
    await assert.rejects(
      () =>
        examService.createOfficialExam(
          { titleFa: 'آزمون', titleEn: 'Exam', fieldId: 2, questionIds: [1], durationMinutes: 30, negativeRatio: 3 },
          designerField1,
          {},
        ),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );

    patchMethod(
      prisma.question,
      'findMany',
      async ({ where }) => {
        capturedQuestionWhere = where;
        return [];
      },
      restores,
    );
    await assert.rejects(
      () =>
        examService.createOfficialExam(
          { titleFa: 'آزمون', titleEn: 'Exam', fieldId: 1, questionIds: [99], durationMinutes: 30, negativeRatio: 3 },
          designerField1,
          {},
        ),
      (err) => err.statusCode === 400 && err.code === 'NO_VALID_QUESTIONS',
    );
    assert.equal(capturedQuestionWhere.fieldId, 1);

    patchMethod(
      prisma.examAttempt,
      'findMany',
      async () => [],
      restores,
    );
    patchMethod(
      prisma.exam,
      'findUnique',
      async () => ({ id: 9, mode: 'OFFICIAL', isPublished: true, fieldId: 2, _count: { questions: 5 } }),
      restores,
    );
    await assert.rejects(
      () => examService.startOfficialExam(9, designerField1),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('gradingService enforces field scope and examQuestion membership', async () => {
  const restores = [];
  try {
    patchMethod(
      prisma.examAttempt,
      'findUnique',
      async () => ({ id: 7, examId: 3, exam: { id: 3, fieldId: 2, mode: 'OFFICIAL', createdById: 99 } }),
      restores,
    );
    patchMethod(prisma.examQuestion, 'findUnique', async () => null, restores);

    const graderField1 = { id: 6, isAdmin: false, fieldId: 1 };
    await assert.rejects(
      () =>
        gradingService.gradeAnswer({
          attemptId: 7,
          questionId: 12,
          graderUser: graderField1,
          manualScore: 0.5,
          finalizeAttempt: false,
          req: {},
        }),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );

    const graderField2 = { id: 6, isAdmin: false, fieldId: 2 };
    await assert.rejects(
      () =>
        gradingService.gradeAnswer({
          attemptId: 7,
          questionId: 999,
          graderUser: graderField2,
          manualScore: 0.5,
          finalizeAttempt: false,
          req: {},
        }),
      (err) => err.statusCode === 400 && err.code === 'QUESTION_NOT_IN_EXAM',
    );
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('ticketService verifies attempt ownership and notifies on public staff reply', async () => {
  const restores = [];
  const notifications = [];
  try {
    patchMethod(prisma.examAttempt, 'findUnique', async () => ({ id: 50, userId: 999 }), restores);
    await assert.rejects(
      () =>
        ticketService.createTicket(
          { id: 10, isAdmin: false, permissions: [] },
          { category: 'SCORE_APPEAL', priority: 'NORMAL', subject: 'Appeal', body: 'Reason', attemptId: 50 },
          {},
        ),
      (err) => err.statusCode === 403 && err.code === 'FORBIDDEN',
    );

    patchMethod(
      prisma.supportTicket,
      'findUnique',
      async () => ({ id: 20, userId: 10, subject: 'Test Ticket', assignedToId: null }),
      restores,
    );
    patchMethod(
      prisma,
      '$transaction',
      async (cb) =>
        cb({
          ticketMessage: { create: async ({ data }) => ({ id: 1, ...data }) },
          supportTicket: { update: async () => ({}) },
        }),
      restores,
    );
    patchMethod(
      prisma.notification,
      'create',
      async ({ data }) => {
        notifications.push(data);
        return { id: 1, ...data };
      },
      restores,
    );
    patchMethod(prisma.securityAuditLog, 'create', async () => ({ id: 1 }), restores);

    const staff = { id: 4, isAdmin: false, permissions: ['tickets.view_all'] };
    await ticketService.replyTicket(20, staff, { body: 'Internal note', isInternal: true }, {});
    assert.equal(notifications.length, 0);

    await ticketService.replyTicket(20, staff, { body: 'Public reply', isInternal: false }, {});
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].userId, 10);
    assert.equal(notifications[0].type, 'SYSTEM');

    // Closed ticket rules: student blocked, staff public reply blocked, staff internal note allowed
    patchMethod(
      prisma.supportTicket,
      'findUnique',
      async () => ({ id: 21, userId: 10, subject: 'Closed Ticket', status: 'CLOSED', assignedToId: 4 }),
      restores,
    );
    await assert.rejects(
      () =>
        ticketService.replyTicket(
          21,
          { id: 10, isAdmin: false, permissions: ['tickets.view_own'] },
          { body: 'One more message', isInternal: false },
          {},
        ),
      (err) => err.statusCode === 400 && err.code === 'TICKET_CLOSED',
    );
    await assert.rejects(
      () => ticketService.replyTicket(21, staff, { body: 'Public on closed', isInternal: false }, {}),
      (err) => err.statusCode === 400 && err.code === 'TICKET_CLOSED_INTERNAL_ONLY',
    );
    await ticketService.replyTicket(21, staff, { body: 'Admin-Support coordination', isInternal: true }, {});
    assert.equal(notifications.length, 1);
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('examService.syncAttemptBatch emits explicit PostgreSQL casts in raw SQL', async () => {
  const restores = [];
  let capturedSql = '';
  try {
    patchMethod(
      prisma.examAttempt,
      'findUnique',
      async () => ({
        id: 1,
        userId: 10,
        examId: 2,
        status: 'IN_PROGRESS',
        deadlineAt: new Date(Date.now() + 60_000),
        tabSwitchCount: 0,
        blurEvents: [],
      }),
      restores,
    );
    patchMethod(prisma.examQuestion, 'findMany', async () => [{ questionId: 5 }], restores);
    patchMethod(
      prisma,
      '$executeRaw',
      async (strings, ...values) => {
        const joined = values[0];
        const joinedText = joined?.sql || (Array.isArray(joined?.strings) ? joined.strings.join('?') : String(joined));
        capturedSql = Array.isArray(strings) ? `${strings[0]}${joinedText}${strings[1] || ''}` : String(strings);
        return 1;
      },
      restores,
    );

    const res = await examService.syncAttemptBatch(1, 10, {
      answers: [{ questionId: 5, selectedOption: null, textAnswer: 'hello', isFlagged: true }],
    });
    assert.equal(res.syncedCount, 1);
    assert.match(capturedSql, /::int/);
    assert.match(capturedSql, /::text/);
    assert.match(capturedSql, /::boolean/);
    assert.match(capturedSql, /::timestamp\(3\)/);
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('taxonomyService enforces permissions and unique field code on createField/createSubject', async () => {
  const restores = [];
  try {
    const lockedDesigner = { id: 2, isAdmin: false, fieldId: 1 };
    await assert.rejects(
      () => taxonomyService.createField({ code: '1290', nameFa: 'هوش مصنوعی', nameEn: 'AI' }, lockedDesigner, {}),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );

    patchMethod(prisma.field, 'findUnique', async ({ where }) => (where.code ? { id: 9 } : null), restores);
    const admin = { id: 1, isAdmin: true, fieldId: null };
    await assert.rejects(
      () => taxonomyService.createField({ code: '1277', nameFa: 'تکراری', nameEn: 'Dup' }, admin, {}),
      (err) => err.statusCode === 409 && err.code === 'FIELD_CODE_EXISTS',
    );

    patchMethod(prisma.field, 'findUnique', async () => ({ id: 2 }), restores);
    await assert.rejects(
      () => taxonomyService.createSubject(2, { nameFa: 'درس جدید', coefficient: 2 }, lockedDesigner, {}),
      (err) => err.statusCode === 403 && err.code === 'FIELD_SCOPE_DENIED',
    );
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('archive retention window clamps to 7..14 days and enforces non-admin RBAC delete limits', async () => {
  const winLow = archiveService.computeArchiveWindow(2);
  const winHigh = archiveService.computeArchiveWindow(30);
  const winMid = archiveService.computeArchiveWindow(10);
  assert.equal(winLow.retentionDays, 7);
  assert.equal(winHigh.retentionDays, 14);
  assert.equal(winMid.retentionDays, 10);

  const restores = [];
  try {
    const designer = { id: 2, isAdmin: false, fieldId: 1 };
    const unrestrictedDesigner = { id: 2, isAdmin: false, fieldId: null };
    const admin = { id: 1, isAdmin: true, fieldId: null };

    // Non-admin cannot physically delete active records directly
    await assert.rejects(
      () => questionService.archiveOrDeleteQuestion(10, designer, {}, { mode: 'permanent' }),
      (err) => err.statusCode === 403 && err.code === 'ADMIN_ONLY_PHYSICAL_DELETE',
    );
    await assert.rejects(
      () => questionService.bulkDeleteQuestions({ year: 1403, mode: 'permanent' }, designer, {}),
      (err) => err.statusCode === 403 && err.code === 'ADMIN_ONLY_PHYSICAL_DELETE',
    );
    await assert.rejects(
      () => taxonomyService.deleteField(1, unrestrictedDesigner, {}, { mode: 'permanent' }),
      (err) => err.statusCode === 403 && err.code === 'ADMIN_ONLY_PHYSICAL_DELETE',
    );

    // Non-admin cannot physically delete from archive while retention window is active
    patchMethod(
      prisma.question,
      'findUnique',
      async () => ({
        id: 10,
        fieldId: 1,
        archivedAt: new Date(),
        purgeAfter: new Date(Date.now() + 5 * 86400_000),
        _count: { attemptAnswers: 0, examQuestions: 0 },
      }),
      restores,
    );
    await assert.rejects(
      () => archiveService.physicallyDeleteArchivedItem('question', 10, designer, {}),
      (err) => err.statusCode === 403 && err.code === 'RETENTION_ACTIVE',
    );

    // Admin can physically delete even before retention expires
    let deletedCalled = false;
    patchMethod(
      prisma.question,
      'delete',
      async () => {
        deletedCalled = true;
        return { id: 10 };
      },
      restores,
    );
    patchMethod(prisma.securityAuditLog, 'create', async () => ({ id: 1 }), restores);
    const adminRes = await archiveService.physicallyDeleteArchivedItem('question', 10, admin, {});
    assert.equal(adminRes.deleted, true);
    assert.equal(deletedCalled, true);

    // Non-admin CAN delete from archive once purgeAfter <= now (expired)
    deletedCalled = false;
    patchMethod(
      prisma.question,
      'findUnique',
      async () => ({
        id: 10,
        fieldId: 1,
        archivedAt: new Date(Date.now() - 15 * 86400_000),
        purgeAfter: new Date(Date.now() - 1000),
        _count: { attemptAnswers: 0, examQuestions: 0 },
      }),
      restores,
    );
    const designerRes = await archiveService.physicallyDeleteArchivedItem('question', 10, designer, {});
    assert.equal(designerRes.deleted, true);
    assert.equal(deletedCalled, true);
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});

test('taxonomyService permanent delete blocks in-use field/subject and questionService bulkDelete splits delete vs archive', async () => {
  const restores = [];
  try {
    const admin = { id: 1, isAdmin: true, fieldId: null };
    patchMethod(
      prisma.field,
      'findUnique',
      async () => ({
        id: 1,
        code: '1277',
        _count: { exams: 1, users: 2 },
        questions: [],
        questionGroups: [],
        subjects: [],
      }),
      restores,
    );
    await assert.rejects(
      () => taxonomyService.deleteField(1, admin, {}, { mode: 'permanent' }),
      (err) => err.statusCode === 409 && err.code === 'FIELD_IN_USE',
    );

    patchMethod(
      prisma.subject,
      'findUnique',
      async () => ({ id: 3, fieldId: 1, _count: { questions: 4 } }),
      restores,
    );
    await assert.rejects(
      () => taxonomyService.deleteSubject(3, admin, {}, { mode: 'permanent' }),
      (err) => err.statusCode === 409 && err.code === 'SUBJECT_IN_USE',
    );

    await assert.rejects(
      () => questionService.bulkDeleteQuestions({}, admin, {}),
      (err) => err.statusCode === 400 && err.code === 'SELECTOR_REQUIRED',
    );

    let deletedIds = [];
    let archivedIds = [];
    patchMethod(
      prisma.question,
      'findMany',
      async () => [
        { id: 11, _count: { attemptAnswers: 0, examQuestions: 0 } },
        { id: 12, _count: { attemptAnswers: 1, examQuestions: 1 } },
      ],
      restores,
    );
    patchMethod(
      prisma.question,
      'deleteMany',
      async ({ where }) => {
        deletedIds = where.id.in;
        return { count: deletedIds.length };
      },
      restores,
    );
    patchMethod(
      prisma.question,
      'updateMany',
      async ({ where }) => {
        archivedIds = where.id.in;
        return { count: archivedIds.length };
      },
      restores,
    );
    patchMethod(prisma, '$transaction', async (ops) => Promise.all(ops), restores);
    patchMethod(prisma.securityAuditLog, 'create', async () => ({ id: 1 }), restores);

    const bulkRes = await questionService.bulkDeleteQuestions({ year: 1403, mode: 'permanent' }, admin, {});
    assert.deepEqual(
      { matchedCount: bulkRes.matchedCount, deletedCount: bulkRes.deletedCount, archivedCount: bulkRes.archivedCount },
      { matchedCount: 2, deletedCount: 1, archivedCount: 1 },
    );
    assert.deepEqual(deletedIds, [11]);
    assert.deepEqual(archivedIds, [12]);
  } finally {
    restores.reverse().forEach((fn) => fn());
  }
});
