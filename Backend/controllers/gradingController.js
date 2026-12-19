const asyncHandler = require('express-async-handler');
const gradingService = require('../services/gradingService');
const { parsePositiveInt } = require('../utils/params');

const getQueue = asyncHandler(async (req, res) => {
  const items = await gradingService.listGradingQueue(req.query.status || 'ALL', req.user);
  res.json({ success: true, items });
});

const gradeAnswer = asyncHandler(async (req, res) => {
  const attempt = await gradingService.gradeAnswer({
    attemptId: parsePositiveInt(req.params.attemptId, 'attemptId'),
    questionId: parsePositiveInt(req.params.questionId, 'questionId'),
    graderUser: req.user,
    manualScore: req.body.manualScore,
    graderNote: req.body.graderNote,
    finalizeAttempt: req.body.finalizeAttempt,
    req,
  });
  res.json({ success: true, attempt });
});

module.exports = {
  getQueue,
  gradeAnswer,
};
