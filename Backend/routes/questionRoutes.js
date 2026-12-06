const express = require('express');
const questionController = require('../controllers/questionController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { questionBodySchema, questionUpdateSchema, bulkImportSchema } = require('../validators/examValidators');

const router = express.Router();

router.use(protect);

router.get('/', requirePermissions('questions.view'), questionController.listQuestions);
router.post('/', requirePermissions('questions.create'), validateBody(questionBodySchema), questionController.createQuestion);
router.post(
  '/bulk-import',
  requirePermissions('questions.import'),
  validateBody(bulkImportSchema),
  questionController.bulkImport,
);
router.patch('/:id', requirePermissions('questions.update'), validateBody(questionUpdateSchema), questionController.updateQuestion);
router.delete('/:id', requirePermissions('questions.delete'), questionController.deleteQuestion);

module.exports = router;
