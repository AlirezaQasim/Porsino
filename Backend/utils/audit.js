const { prisma } = require('../config/db');

async function logAudit({ actorId = null, action, targetType = null, targetId = null, status = 'SUCCESS', req = null, metadata = undefined }) {
  try {
    await prisma.securityAuditLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId: targetId !== null && targetId !== undefined ? String(targetId) : null,
        status,
        ipAddress: req?.ip || req?.headers?.['x-forwarded-for'] || null,
        userAgent: req?.headers?.['user-agent'] ? String(req.headers['user-agent']).slice(0, 255) : null,
        metadata,
      },
    });
  } catch (err) {
    console.error('[AUDIT_LOG_ERROR]', err.message);
  }
}

module.exports = { logAudit };
