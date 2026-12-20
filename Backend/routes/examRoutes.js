const express = require('express');
const examController = require('../controllers/examController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions, requireAnyPermission } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  createFieldSchema,
  updateFieldSchema,
  createSubjectSchema,
  updateSubjectSchema,
  createOfficialExamSchema,
  updateOfficialExamSchema,
  startCustomExamSchema,
  saveAnswerSchema,
  blurEventSchema,
  syncAttemptSchema,
  submitAttemptSchema,
} = require('../validators/examValidators');

const router = express.Router();

// Public taxonomy listing for landing/builder preview
router.get('/taxonomy', examController.getTaxonomy);

router.use(protect);

router.post(
  '/fields',
  requireAnyPermission('exams.manage', 'exams.create'),
  validateBody(createFieldSchema),
  examController.createField,
);
router.patch(
  '/fields/:fieldId',
  requireAnyPermission('exams.manage', 'exams.create'),
  validateBody(updateFieldSchema),
  examController.updateField,
);
router.delete(
  '/fields/:fieldId',
  requireAnyPermission('exams.manage', 'exams.create'),
  examController.deleteField,
);
router.post(
  '/fields/:fieldId/subjects',
  requireAnyPermission('exams.manage', 'exams.create', 'questions.create'),
  validateBody(createSubjectSchema),
  examController.createSubject,
);
router.patch(
  '/subjects/:subjectId',
  requireAnyPermission('exams.manage', 'exams.create', 'questions.update'),
  validateBody(updateSubjectSchema),
  examController.updateSubject,
);
router.delete(
  '/subjects/:subjectId',
  requireAnyPermission('exams.manage', 'exams.create', 'questions.delete'),
  examController.deleteSubject,
);

router.get(
  '/pool-stats',
  requireAnyPermission('exams.create', 'exams.manage'),
  examController.getOfficialPoolStats,
);
router.get(
  '/official',
  requireAnyPermission('exams.take', 'exams.create', 'exams.manage'),
  examController.getOfficialExams,
);
router.get(
  '/upcoming',
  requirePermissions('exams.take'),
  examController.getUpcomingExams,
);
router.post('/official/:id/register', requirePermissions('exams.take'), examController.registerForExam);
router.delete('/official/:id/register', requirePermissions('exams.take'), examController.unregisterFromExam);
router.post(
  '/official',
  requirePermissions('exams.create'),
  validateBody(createOfficialExamSchema),
  examController.createOfficialExam,
);
router.patch(
  '/official/:id',
  requireAnyPermission('exams.create', 'exams.manage'),
  validateBody(updateOfficialExamSchema),
  examController.updateOfficialExam,
);
router.patch('/official/:id/publish', requireAnyPermission('exams.manage', 'exams.create'), examController.togglePublishExam);
router.post('/official/:id/start', requirePermissions('exams.take'), examController.startOfficialExam);

router.post(
  '/custom/start',
  requirePermissions('exams.take'),
  validateBody(startCustomExamSchema),
  examController.startCustomExam,
);

router.get('/attempts/mine', requirePermissions('exams.results_own'), examController.getMyReportCards);
router.get('/attempts/:attemptId', requireAnyPermission('exams.take', 'sessions.monitor'), examController.getAttempt);
router.put(
  '/attempts/:attemptId/answer',
  requirePermissions('exams.take'),
  validateBody(saveAnswerSchema),
  examController.saveAnswer,
);
router.post(
  '/attempts/:attemptId/blur',
  requirePermissions('exams.take'),
  validateBody(blurEventSchema),
  examController.recordBlur,
);
router.post(
  '/attempts/:attemptId/sync',
  requirePermissions('exams.take'),
  validateBody(syncAttemptSchema),
  examController.syncAttempt,
);
router.post(
  '/attempts/:attemptId/submit',
  requirePermissions('exams.take'),
  validateBody(submitAttemptSchema),
  examController.submitAttempt,
);
router.get(
  '/attempts/:attemptId/report-card',
  requireAnyPermission('exams.results_own', 'grading.view_queue', 'exams.manage'),
  examController.getReportCard,
);

module.exports = router;
