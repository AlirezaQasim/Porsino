const express = require('express');
const { z } = require('zod');
const monitoringController = require('../controllers/monitoringController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');

const router = express.Router();

const heartbeatSchema = z.object({
  area: z
    .enum([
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
    ])
    .default('OTHER'),
  attemptId: z.number().int().positive().nullable().optional(),
});

router.use(protect);

// Any authenticated user can send a lightweight ephemeral presence heartbeat
router.post('/heartbeat', validateBody(heartbeatSchema), monitoringController.heartbeat);

// Strict least-privilege Admin gate for aggregated & individual exam analytics and diagnostics
// (QUESTION_DESIGNER lacks users.view/audit.view; SUPPORT lacks exams.manage/audit.view)
router.get('/overview', requirePermissions('exams.manage', 'users.view', 'audit.view'), monitoringController.getOverview);
router.get('/exams/:id/details', requirePermissions('exams.manage', 'users.view', 'audit.view'), monitoringController.getExamDetails);
router.get('/candidates', requirePermissions('exams.manage', 'users.view', 'audit.view'), monitoringController.getCandidates);
router.get(
  '/attempts/:attemptId/diagnostics',
  requirePermissions('exams.manage', 'users.view', 'audit.view'),
  monitoringController.getAttemptDiagnostics,
);

module.exports = router;
