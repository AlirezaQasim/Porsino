const express = require('express');
const archiveController = require('../controllers/archiveController');
const { protect } = require('../middleware/authMiddleware');
const { requireAnyPermission } = require('../middleware/rbacMiddleware');

const router = express.Router();

router.use(protect);

router.get(
  '/',
  requireAnyPermission('questions.view', 'questions.delete', 'exams.manage'),
  archiveController.getArchive,
);
router.post(
  '/purge-expired',
  requireAnyPermission('questions.delete', 'exams.manage'),
  archiveController.purgeExpired,
);
router.post(
  '/:kind/:id/restore',
  requireAnyPermission('questions.update', 'questions.delete', 'exams.manage'),
  archiveController.restoreItem,
);
router.delete(
  '/:kind/:id',
  requireAnyPermission('questions.delete', 'exams.manage'),
  archiveController.purgeItem,
);

module.exports = router;
