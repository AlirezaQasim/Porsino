const express = require('express');
const ticketController = require('../controllers/ticketController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions, requireAnyPermission } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  createTicketSchema,
  replyTicketSchema,
  ticketStatusSchema,
  rejectExamRequestSchema,
  grantMakeupSchema,
} = require('../validators/examValidators');

const router = express.Router();

router.use(protect);

router.get('/', requireAnyPermission('tickets.view_own', 'tickets.view_all'), ticketController.getTickets);
router.post('/', requirePermissions('tickets.create'), validateBody(createTicketSchema), ticketController.createTicket);
router.post(
  '/:id/reply',
  requireAnyPermission('tickets.reply', 'tickets.view_own'),
  validateBody(replyTicketSchema),
  ticketController.replyTicket,
);
router.patch(
  '/:id/status',
  requirePermissions('tickets.resolve'),
  validateBody(ticketStatusSchema),
  ticketController.updateStatus,
);
router.get('/sessions/active', requirePermissions('sessions.monitor'), ticketController.getActiveSessions);
router.get('/:id/candidate-attempts', requirePermissions('exams.manage'), ticketController.getCandidateContext);
router.post(
  '/:id/reject-retake',
  requirePermissions('exams.manage'),
  validateBody(rejectExamRequestSchema),
  ticketController.rejectRetake,
);
router.post(
  '/:id/grant-makeup',
  requirePermissions('exams.manage'),
  validateBody(grantMakeupSchema),
  ticketController.grantMakeup,
);

module.exports = router;
