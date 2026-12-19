const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');

async function createNotification({
  userId,
  type = 'SYSTEM',
  titleFa,
  titleEn,
  bodyFa,
  bodyEn,
  link = null,
}) {
  return prisma.notification.create({
    data: {
      userId,
      type,
      titleFa,
      titleEn,
      bodyFa,
      bodyEn,
      link,
    },
  });
}

async function listMyNotifications(userId, limit = 30) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(50, Math.max(5, Number(limit) || 30)),
    }),
    prisma.notification.count({
      where: { userId, isRead: false },
    }),
  ]);
  return { items, unreadCount };
}

async function markNotificationRead(userId, id) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing || existing.userId !== userId) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  }
  return prisma.notification.update({
    where: { id },
    data: { isRead: true },
  });
}

async function markAllNotificationsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return { updatedCount: result.count };
}

module.exports = {
  createNotification,
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
