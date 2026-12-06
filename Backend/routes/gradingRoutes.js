const express = require('express');
const gradingController = require('../controllers/gradingController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { gradeAnswerSchema } = require('../validators/examValidators');

const router = express.Router();

router.use(protect);

router.get('/queue', requirePermissions('grading.view_queue'), gradingController.getQueue);
router.put(
  '/attempts/:attemptId/questions/:questionId',
  requirePermissions('grading.grade'),
  validateBody(gradeAnswerSchema),
  gradingController.gradeAnswer,
);

module.exports = router;
