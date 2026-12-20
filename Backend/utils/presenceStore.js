const PRESENCE_TTL_MS = 2 * 60 * 1000; // 2-minute ephemeral sliding TTL

const ALLOWED_AREAS = new Set([
  'DASHBOARD',
  'EXAMS',
  'EXAM_RUNNER',
  'REPORT_CARD',
  'QUESTIONS',
  'GRADING',
  'SUPPORT',
  'ADMIN',
  'PROFILE',
  'OTHER',
]);

// Strictly ephemeral in-memory map — never persisted to DB (privacy by design)
const activeMap = new Map();

function normalizeArea(area) {
  const upper = String(area || 'OTHER').toUpperCase();
  return ALLOWED_AREAS.has(upper) ? upper : 'OTHER';
}

function pruneExpired(nowMs = Date.now()) {
  for (const [userId, entry] of activeMap.entries()) {
    if (nowMs - entry.lastSeenAtMs > PRESENCE_TTL_MS) {
      activeMap.delete(userId);
    }
  }
}

function touchPresence(user, { area = 'OTHER', attemptId = null } = {}, nowMs = Date.now()) {
  if (!user || !user.id) return null;
  pruneExpired(nowMs);

  const safeArea = normalizeArea(area);
  const safeAttemptId =
    attemptId && Number.isInteger(Number(attemptId)) && Number(attemptId) > 0
      ? Number(attemptId)
      : null;

  const entry = {
    userId: Number(user.id),
    username: user.username,
    fullName: user.fullName || null,
    roles: Array.isArray(user.roles) ? user.roles.map((r) => r.code || r) : [],
    area: safeArea,
    attemptId: safeArea === 'EXAM_RUNNER' || safeArea === 'REPORT_CARD' ? safeAttemptId : null,
    lastSeenAtMs: nowMs,
  };
  activeMap.set(entry.userId, entry);
  return entry;
}

function removePresence(userId) {
  if (userId) activeMap.delete(Number(userId));
}

function clearPresenceStore() {
  activeMap.clear();
}

function getPresenceSnapshot(nowMs = Date.now()) {
  pruneExpired(nowMs);

  const byArea = {};
  for (const key of ALLOWED_AREAS) {
    byArea[key] = 0;
  }

  const activeUsers = [];
  for (const entry of activeMap.values()) {
    byArea[entry.area] = (byArea[entry.area] || 0) + 1;
    activeUsers.push({
      userId: entry.userId,
      username: entry.username,
      fullName: entry.fullName,
      roles: entry.roles,
      area: entry.area,
      attemptId: entry.attemptId,
      lastSeenAt: new Date(entry.lastSeenAtMs).toISOString(),
      secondsAgo: Math.max(0, Math.floor((nowMs - entry.lastSeenAtMs) / 1000)),
    });
  }

  activeUsers.sort((a, b) => a.secondsAgo - b.secondsAgo);

  return {
    ttlSeconds: Math.floor(PRESENCE_TTL_MS / 1000),
    onlineTotal: activeUsers.length,
    byArea,
    activeUsers,
  };
}

/**
 * Privacy-minimized IP masking for incident troubleshooting logs.
 * IPv4: 185.12.34.56 -> 185.12.x.x
 * IPv6: keeps first 3 segments.
 */
function maskIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return null;
  const cleaned = rawIp.replace(/^::ffff:/i, '').trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)) {
    const parts = cleaned.split('.');
    return `${parts[0]}.${parts[1]}.x.x`;
  }
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').filter(Boolean);
    return `${parts.slice(0, 3).join(':')}:****`;
  }
  return 'masked';
}

module.exports = {
  PRESENCE_TTL_MS,
  ALLOWED_AREAS,
  touchPresence,
  removePresence,
  clearPresenceStore,
  getPresenceSnapshot,
  maskIp,
};
