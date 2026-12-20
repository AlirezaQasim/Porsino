const { prisma } = require('../config/db');
const { env } = require('../config/env');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Privacy-by-design retention cleanup:
 * Anonymizes raw IP address and User-Agent on SecurityAuditLog records older than
 * AUDIT_IP_RETENTION_DAYS (default 60 days), while preserving event action & timestamps
 * for security accountability.
 */
async function anonymizeExpiredAuditPii(retentionDays = env.auditIpRetentionDays) {
  const safeDays = Math.min(365, Math.max(7, Math.floor(Number(retentionDays) || 60)));
  const cutoff = new Date(Date.now() - safeDays * DAY_MS);

  const result = await prisma.securityAuditLog.updateMany({
    where: {
      createdAt: { lt: cutoff },
      OR: [{ ipAddress: { not: null } }, { userAgent: { not: null } }],
    },
    data: {
      ipAddress: null,
      userAgent: null,
    },
  });

  return {
    retentionDays: safeDays,
    cutoff,
    anonymizedCount: result.count,
  };
}

module.exports = { anonymizeExpiredAuditPii };
