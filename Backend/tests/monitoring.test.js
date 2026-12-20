const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PRESENCE_TTL_MS,
  touchPresence,
  clearPresenceStore,
  getPresenceSnapshot,
  maskIp,
} = require('../utils/presenceStore');
const { summarizeUserAgent } = require('../services/monitoringService');
const { prisma } = require('../config/db');
const { anonymizeExpiredAuditPii } = require('../services/retentionService');

test('presenceStore tracks ephemeral user areas and evicts expired entries after TTL', () => {
  clearPresenceStore();
  const base = Date.now();
  touchPresence({ id: 1, username: 'admin', roles: [{ code: 'ADMIN' }] }, { area: 'ADMIN' }, base);
  touchPresence({ id: 2, username: 'stud1', roles: [{ code: 'STUDENT' }] }, { area: 'EXAM_RUNNER', attemptId: 9 }, base);
  touchPresence({ id: 3, username: 'stud2', roles: [{ code: 'STUDENT' }] }, { area: 'REPORT_CARD', attemptId: 5 }, base + 60_000);

  let snap = getPresenceSnapshot(base + 70_000);
  assert.equal(snap.onlineTotal, 3);
  assert.equal(snap.byArea.EXAM_RUNNER, 1);
  assert.equal(snap.byArea.REPORT_CARD, 1);
  assert.equal(snap.byArea.ADMIN, 1);
  assert.equal(snap.activeUsers[0].email, undefined, 'Must never expose email in presence snapshot');

  // After TTL from `base`, users 1 & 2 expire while user 3 remains active
  snap = getPresenceSnapshot(base + PRESENCE_TTL_MS + 10_000);
  assert.equal(snap.onlineTotal, 1);
  assert.equal(snap.activeUsers[0].username, 'stud2');
  clearPresenceStore();
});

test('maskIp masks IPv4 and IPv6 addresses for privacy minimization', () => {
  assert.equal(maskIp('185.12.34.56'), '185.12.x.x');
  assert.equal(maskIp('::ffff:127.0.0.1'), '127.0.x.x');
  assert.equal(maskIp('2001:db8:85a3:0:0:8a2e:370:7334'), '2001:db8:85a3:****');
  assert.equal(maskIp(null), null);
});

test('summarizeUserAgent reduces raw UA string to coarse browser / OS', () => {
  assert.equal(
    summarizeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0'),
    'Chrome / Windows',
  );
  assert.equal(
    summarizeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1'),
    'Safari / iOS',
  );
});

test('anonymizeExpiredAuditPii clears IP/UA older than retentionDays while preserving audit events', async () => {
  const origUpdateMany = prisma.securityAuditLog.updateMany;
  let capturedArgs = null;
  prisma.securityAuditLog.updateMany = async (args) => {
    capturedArgs = args;
    return { count: 4 };
  };
  try {
    const res = await anonymizeExpiredAuditPii(60);
    assert.equal(res.retentionDays, 60);
    assert.equal(res.anonymizedCount, 4);
    assert.deepEqual(capturedArgs.data, { ipAddress: null, userAgent: null });
    assert.ok(capturedArgs.where.createdAt.lt instanceof Date);
  } finally {
    prisma.securityAuditLog.updateMany = origUpdateMany;
  }
});
