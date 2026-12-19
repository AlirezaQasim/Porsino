const asyncHandler = require('express-async-handler');
const notificationService = require('../services/notificationService');
const { parsePositiveInt } = require('../utils/params');

const getMine = asyncHandler(async (req, res) => {
  const result = await notificationService.listMyNotifications(req.user.id, req.query.limit);
  res.json({ success: true, ...result });
});

const markRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markNotificationRead(
    req.user.id,
    parsePositiveInt(req.params.id, 'id'),
  );
  res.json({ success: true, notification });
});

const markAllRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllNotificationsRead(req.user.id);
  res.json({ success: true, ...result });
});

module.exports = {
  getMine,
  markRead,
  markAllRead,
};
