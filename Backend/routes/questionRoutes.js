const express = require('express');
const questionController = require('../controllers/questionController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  questionBodySchema,
  questionUpdateSchema,
  bulkImportSchema,
  bulkDeleteQuestionsSchema,
  questionGroupSchema,
  questionGroupUpdateSchema,
} = require('../validators/examValidators');

const router = express.Router();

router.use(protect);

// Question Groups / Exam Cohorts (e.g., آزمون ۲۰ تیر ۱۴۰۳)
router.get('/groups', requirePermissions('questions.view'), questionController.listGroups);
router.post(
  '/groups',
  requirePermissions('questions.create'),
  validateBody(questionGroupSchema),
  questionController.createGroup,
);
router.patch(
  '/groups/:id',
  requirePermissions('questions.update'),
  validateBody(questionGroupUpdateSchema),
  questionController.updateGroup,
);
router.delete(
  '/groups/:id',
  requirePermissions('questions.delete'),
  questionController.deleteGroup,
);

router.get('/', requirePermissions('questions.view'), questionController.listQuestions);
router.post('/', requirePermissions('questions.create'), validateBody(questionBodySchema), questionController.createQuestion);
router.post(
  '/bulk-import',
  requirePermissions('questions.import'),
  validateBody(bulkImportSchema),
  questionController.bulkImport,
);
router.post(
  '/bulk-delete',
  requirePermissions('questions.delete'),
  validateBody(bulkDeleteQuestionsSchema),
  questionController.bulkDelete,
);
router.get('/:id', requirePermissions('questions.view'), questionController.getQuestion);
router.patch('/:id', requirePermissions('questions.update'), validateBody(questionUpdateSchema), questionController.updateQuestion);
router.delete('/:id', requirePermissions('questions.delete'), questionController.deleteQuestion);

module.exports = router;
